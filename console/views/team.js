// Team and tasks (12.14): work assigned down the reporting line, and its completion climbing back up.
// Tabs: what waits for me (to verify, close or countersign), my own tasks, my team's tasks, what I assigned, the
// organisation chart, and for the CAIO and the auditor every task. Each task opens in a drawer that draws its
// reporting line: the posts it climbs, each stamped as it verifies, ending in the seal when it closes.
import { t as tr } from "../i18n.js";
import { api, closeDrawer, dataTable, drawer, dueChip, empty, field, figures, fmtDate, fmtTime, h, hashText, icon, meter, pageHead, tabNav, toast } from "../ui.js";
import { stackedBars, STATE } from "../charts.js";
import { openDispatch } from "./dispatch.js";
import { inspectorPane, queuePane, workbench, strip } from "../kit.js";

const STATE_LABEL = { assigned: "Assigned", in_progress: "In progress", reported: "Being verified", verified: "Ready to close", closed: "Closed",
  returned: "Returned for changes", withdrawn: "Withdrawn" };
const STATE_KIND = { assigned: "seal", in_progress: "seal", reported: "warn", verified: "warn", closed: "ok", returned: "bad", withdrawn: "" };
const ACTION = { "task.assigned": "Assigned", "task.progress": "Progress recorded", "task.reported": "Reported complete", "task.verified": "Verified",
  "task.returned": "Returned", "task.signed": "Signed to close", "task.countersigned": "Countersigned", "task.closed": "Closed", "task.withdrawn": "Withdrawn" };
const PRIORITY = { high: ["High priority", "bad"], low: ["Low priority", ""] };

const stateLabel = (t) => (t.state === "verified" && t.four_eyes && t.closed_by ? "Awaiting countersignature" : STATE_LABEL[t.state]);
const stateChip = (t) => h("span", { class: `chip ${t.overdue ? "bad" : STATE_KIND[t.state]}` }, t.overdue ? "Overdue" : stateLabel(t));

export async function teamView(ctx) {
  const u = ctx.user;
  const all = ["caio", "auditor"].includes(u.role);
  const TABS = [
    { id: "waiting", label: "Waiting for me" },
    { id: "mine", label: "My tasks" },
    { id: "team", label: "My team" },
    { id: "assigned", label: "Assigned by me" },
    { id: "organisation", label: "Organisation" },
    ...(all ? [{ id: "all", label: "All tasks" }] : []),
  ];
  const q = ctx.lensQuery();
  const [waiting, mine, team, overview, allDirectives] = await Promise.all([
    api(`/api/tasks?view=awaiting&${q}`), api(`/api/tasks?view=mine&${q}`), api(`/api/tasks?view=team&${q}`), api("/api/org/team"),
    api("/api/directives").catch(() => [])]);
  const dirList = Array.isArray(allDirectives) ? allDirectives : [];
  const dirMine = dirList.filter((d) => d.assigned_to === u.login && d.state !== "approved");
  const dirGiven = dirList.filter((d) => (d.issued_by === u.login || d.assigned_by === u.login || d.created_by === u.login) && d.state !== "approved");
  const dirPanel = (rows, heading, sub, linkList) => rows.length ? h("section", { class: "panel flush", style: { marginTop: "14px" } },
    h("div", { class: "panel-head" },
      h("div", {}, h("h2", {}, `${heading} (${rows.length})`), h("p", {}, sub)),
      h("a", { class: "btn small", href: `#/quality/directives?list=${linkList}` }, "Open in Directives")),
    dataTable({ caption: heading, rows, initialSort: { key: "due", dir: 1 }, columns: [
      { key: "title", label: "Directive", title: true, sort: (d) => d.title, render: (d) => h("div", {}, h("strong", {}, d.title), d.criterion ? h("div", { class: "small muted" }, d.criterion) : null) },
      { key: "office", label: "Office", render: (d) => ctx.officeName(d.office) },
      { key: "assigned_to", label: "Assigned to" },
      { key: "state", label: "Status", render: (d) => h("span", { class: `chip ${d.state === "approved" ? "ok" : "warn"}` }, d.state) },
      { key: "due", label: "Due", sort: (d) => d.due_on || "", render: (d) => d.due_on ? dueChip(d.due_on) : "—" },
    ] })) : null;
  const tab = TABS.some((x) => x.id === ctx.path[1]) ? ctx.path[1] : waiting.length ? "waiting" : (mine.some(open) || dirMine.length) ? "mine" : "team";
  if (ctx.query.task && ![waiting, mine, team].some((l) => l.some((x) => String(x.id) === ctx.query.task))) setTimeout(() => openTask(ctx, Number(ctx.query.task)), 0);

  let body;
  if (tab === "waiting") body = taskPanel(ctx, waiting, "Waiting for you", "Reports to verify, work to close and countersignatures, oldest due first.",
    empty("Nothing is waiting for you.", "When someone below you reports work done, it comes here for you to verify, return or close."));
  else if (tab === "mine") body = h("div", { class: "stack-lg" },
    taskPanel(ctx, mine, "Your tasks", "Record progress as you go; report it complete with a sentence on what was done.",
      empty("No task is assigned to your post.", "Tasks given to your post appear here, with who assigned them and when they are due.")),
    dirPanel(dirMine, "Directives assigned to you", "Framework/metric work issued via Assign work (submit evidence under Quality → Directives).", "mine"));
  else if (tab === "team") body = await teamTab(ctx, team, overview);
  else if (tab === "assigned") body = h("div", { class: "stack-lg" },
    taskPanel(ctx, await api(`/api/tasks?view=assigned&${q}`), "Tasks you assigned", "Each shows who has it now and why.",
      empty("You have not assigned a task.", "Use Assign in the top bar, or press Alt+A.", canAssign(u) ? h("button", { class: "btn primary", type: "button", onclick: () => openDispatch() }, "Assign a task") : null)),
    dirPanel(dirGiven, "Directives you assigned", "Framework/metric work issued via Assign work.", "open"));
  else if (tab === "organisation") body = await orgTab(ctx);
  else body = taskPanel(ctx, await api(`/api/tasks?view=all&${q}`), "Every task", "All posts, all states, including withdrawn tasks.", empty("No task yet.", ""));

  const mineOpen = mine.filter(open);
  void figures;
  const L = ctx.lens;
  const lensText = `${L.year}, ${{ odd: "odd semester", even: "even semester", year: "whole year" }[L.semester]}, ${L.school === "all" ? "whole university" : ctx.facultyName(L.school)}`;
  if (tab === "organisation") {
    return h("div", { class: "page fit bench" },
      pageHead("Organisation", "Seniority as the university sets it. Work reports up these lines; the right to assign is granted separately."),
      body);
  }
  return h("div", { class: `page tasks fit${tab === "team" ? " bench" : ""}` },
    pageHead("Tasks", `${lensText}. Work goes down the reporting line; its completion comes back up the same line.`,
      canAssign(u) ? h("a", { class: "btn primary", href: "#/assign", title: "Alt+A" }, icon("plus", 18), "Assign a task") : null),
    ctx.sectionBar("team", tab, TABS.map((x) => ({ ...x, n: { waiting: waiting.length || null, mine: (mineOpen.length + dirMine.length) || null, assigned: dirGiven.length || null }[x.id] }))),
    body);
}

const open = (t) => ["assigned", "in_progress", "returned", "reported", "verified"].includes(t.state);
const canAssign = (u) => u.role !== "auditor" && (u.role === "caio" || (u.post && u.post.tier < 6));

function trail(t) {
  // The completion's path as dots: the assignee, each verifying post, the closer. Filled when passed.
  const n = { assigned: 0, in_progress: 0, returned: 0, reported: 1, verified: 2, closed: 3, withdrawn: 0 }[t.state];
  return h("span", { class: "trail", "aria-hidden": "true" },
    h("i", { class: n >= 1 ? "done" : t.state === "returned" ? "back" : "now" }), h("i", { class: n >= 2 ? "done" : n === 1 ? "now" : "" }), h("i", { class: n >= 3 ? "done" : n === 2 ? "now" : "" }));
}

// A task list with the selected task read beside it (12.17): step through with the mouse or J and K; the drawer is
// kept for narrow screens, where there is no room beside the list.
function taskList(ctx, rows, onPick) {
  const items = new Map();
  const list = h("div", { class: "queue", role: "listbox", "aria-label": "Tasks", tabindex: "-1" }, rows.map((t) => {
    const el = h("button", { class: `q-item${t.overdue ? " sev-high" : ""}`, type: "button", role: "option", "aria-selected": "false", onclick: () => onPick(t) },
      h("span", { class: "q-meta" }, stateChip(t), dueChip(t.due_on, t.state === "closed"), t.four_eyes ? h("span", { class: "kind" }, "Countersignature") : null),
      h("strong", { class: "clamp" }, t.title),
      h("span", { class: "sub" }, `${t.assignee.short}, from ${t.assigner_short}`),
      t.with ? h("span", { class: "row now-line", style: { gap: "8px", flexWrap: "nowrap" } }, trail(t), h("span", { class: "small muted" }, `With ${t.with.short} ${t.with.why}`)) : null);
    items.set(t.id, el);
    return el;
  }));
  list.addEventListener("keydown", (e) => {
    const k = e.key.toLowerCase();
    if (!["j", "k", "arrowdown", "arrowup"].includes(k)) return;
    e.preventDefault();
    const ids = rows.map((x) => x.id);
    const cur = ids.findIndex((id) => items.get(id).getAttribute("aria-selected") === "true");
    const next = rows[Math.min(rows.length - 1, Math.max(0, cur + (k === "j" || k === "arrowdown" ? 1 : -1)))];
    onPick(next); items.get(next.id).focus();
  });
  return { list, mark: (id) => items.forEach((el, k) => el.setAttribute("aria-selected", String(k === id))) };
}

function taskPanel(ctx, rows, title, sub, emptyEl) {
  let bench;
  const inState = (t, v) => v === "overdue" ? !!t.overdue : v === "verifying" ? ["reported", "verified"].includes(t.state) : v === "closed" ? t.state === "closed" : open(t);
  const queue = queuePane({
    title,
    note: sub,
    pageSize: 12,
    items: rows,
    key: (t) => t.id,
    searchLabel: "Search tasks or assignees",
    text: (t) => `${t.title} ${t.assignee.short} ${t.assigner_short}`,
    filters: [{ id: "state", label: "States", all: "Any state", options: [["open", "Open"], ["overdue", "Overdue"], ["verifying", "Being verified"], ["closed", "Closed"]], test: inState }],
    sort: [{ id: "due", label: "Due first", by: (x, y) => String(x.due_on || "9").localeCompare(String(y.due_on || "9")) },
      { id: "new", label: "Latest first", by: (x, y) => y.id - x.id }],
    row: (t) => ({
      meta: [stateChip(t), dueChip(t.due_on, t.state === "closed"), t.four_eyes ? h("span", { class: "kind" }, "Countersignature") : null].filter(Boolean),
      title: t.title,
      aside: trail(t),
      sub: `${t.assignee.short}, from ${t.assigner_short}${t.with ? `. With ${t.with.short} ${t.with.why}` : ""}`,
      tone: t.overdue ? "bad" : "",
    }),
    empty: emptyEl || empty("No tasks here."),
    onPick: async (t) => {
      if (!t) { bench.show(overviewPane()); return; }
      const r = await taskDetail(ctx, t.id, () => ctx.reload());
      if (r) bench.show(inspectorPane({ title: r.t.title, sub: r.subtitle, back: () => queue.clear(), tabs: [{ id: "d", label: "Task", render: () => r.el }] }));
    },
  });
  const overviewPane = () => inspectorPane({
    title,
    sub: sub || "Pick any task on the left to inspect its reporting line and actions.",
    tabs: [{ id: "o", label: "Overview", render: () => strip([
      { label: "Total", value: String(rows.length) },
      { label: "Overdue", value: String(rows.filter((x) => x.overdue).length), tone: rows.some((x) => x.overdue) ? "bad" : "" },
      { label: "Open", value: String(rows.filter((x) => open(x)).length) },
      { label: "Closed", value: String(rows.filter((x) => x.state === "closed").length), tone: "ok" },
    ]) }],
  });
  bench = workbench(queue, overviewPane());
  if (ctx.query.task) setTimeout(() => queue.pick(Number(ctx.query.task)), 0);
  return bench.el;
}

// My team (14.0-d): the team's tasks as a queue, filtered by the unit they sit under and by state; the overview is the
// load by direct report, and a picked task reads in the inspector with its full reporting line.
async function teamTab(ctx, team, overview) {
  if (!orgCache) orgCache = await api("/api/org");
  const rows = overview.reports.map((r) => ({ ...r, label: r.short, closed: r.closed_30, open: r.open - r.overdue }));
  const busy = rows.filter((r) => r.total);
  const STATES = [["open", "Open"], ["overdue", "Overdue"], ["verifying", "Being verified"], ["closed", "Closed"]];
  const inState = (t, v) => v === "overdue" ? !!t.overdue : v === "verifying" ? ["reported", "verified"].includes(t.state) : v === "closed" ? t.state === "closed" : open(t);
  const overviewPane = () => inspectorPane({ title: "Who is carrying what", sub: "All academic years combined — open/overdue work, being verified, and closed in the last 30 days. Switch the top ribbon to 2026-27 to inspect them in the list.",
    tabs: [
      { id: "load", label: "Load by report", render: () => busy.length ? stackedBars({ title: "Load by direct report, including everyone under them", rows: busy, keys: ["overdue", "open", "awaiting", "closed"],
        note: `Each bar counts a post and everyone below it.${busy.length < rows.length ? ` ${rows.length - busy.length} with no tasks are left out.` : ""}`,
        onPick: (r) => { location.hash = ctx.href("team/team", { under: r.code }); } }) : empty("No post reports to yours.", "Your team view fills when posts report to yours.") },
      { id: "reports", label: overview.via?.length ? "Units" : "Direct reports", render: () => rows.length ? h("ul", { class: "pulse-list" }, rows.map((r) => h("li", {},
        h("a", { href: ctx.href("team/team", { under: r.code }), class: "strong-link" }, r.short),
        h("span", { class: "small muted" }, `${r.size === 1 ? "No posts below" : `${r.size - 1} ${r.size === 2 ? "post" : "posts"} below`}. ${r.open || r.awaiting ? `${r.open} open${r.overdue ? `, ${r.overdue} overdue` : ""}${r.awaiting ? `, ${r.awaiting} being verified` : ""}` : "Nothing open"}.`))))
        : h("p", { class: "muted" }, "No post reports to yours.") },
    ] });
  let bench;
  const queue = queuePane({
    title: "Your team's tasks", items: team, key: (t) => t.id, searchLabel: "Search tasks",
    text: (t) => `${t.title} ${t.assignee.short} ${t.assigner_short}`,
    filters: [
      { id: "under", label: "Units", all: "Whole team", initial: ctx.query.under || "", options: rows.map((r) => [r.code, r.short]), test: (t, v) => subtreeOf(v, t) },
      { id: "state", label: "States", all: "Any state", options: STATES, test: inState },
    ],
    sort: [{ id: "due", label: "Due first", by: (x, y) => String(x.due_on || "9").localeCompare(String(y.due_on || "9")) },
      { id: "new", label: "Latest first", by: (x, y) => y.id - x.id }],
    row: (t) => ({ meta: [stateChip(t), dueChip(t.due_on, t.state === "closed"), t.four_eyes ? h("span", { class: "kind" }, "Countersignature") : null].filter(Boolean),
      title: t.title, aside: trail(t), sub: `${t.assignee.short}, from ${t.assigner_short}${t.with ? `. With ${t.with.short} ${t.with.why}` : ""}`, tone: t.overdue ? "bad" : "" }),
    empty: empty("No task in your team for this year/semester.", "Switch the top ribbon Academic year (e.g. 2026-27) to see tasks assigned in other years."),
    onPick: async (t) => {
      if (!t) { bench.show(overviewPane()); return; }
      const r = await taskDetail(ctx, t.id, () => ctx.reload());
      if (r) bench.show(inspectorPane({ title: r.t.title, sub: r.subtitle, back: () => queue.clear(), tabs: [{ id: "d", label: "Task", render: () => r.el }] }));
    },
  });
  bench = workbench(queue, overviewPane());
  if (ctx.query.task) setTimeout(() => queue.pick(Number(ctx.query.task)), 0);
  return bench.el;
}

// The team list does not carry each task's full chain, so the filter asks the server's organisation once.
let orgCache = null;
function subtreeOf(code, task) {
  if (!orgCache) return false;
  const kids = new Map(orgCache.positions.map((p) => [p.code, p.children]));
  const stack = [code], seen = new Set();
  while (stack.length) { const c = stack.pop(); if (seen.has(c)) continue; seen.add(c); stack.push(...(kids.get(c) || [])); }
  return seen.has(task.assignee.code);
}

// The organisation in protocol order (12.18), drawn as a tree with its lines: the President (with the Internal
// Auditor beside), the Vice-Chancellor, the central officers, and under the Registrar the Dean-Academics, the Chief
// AI Officer and the Registrar's office. The faculties under the Dean-Academics follow as a band, each Dean with the
// Academic Administrator and Coordinators who report through them. Every card opens the post.
async function orgTab(ctx) {
  const org = await api("/api/org");
  orgCache = org;
  const by = new Map(org.positions.map((p) => [p.code, p]));
  const load = (x) => h("span", { class: "load" },
    x.overdue ? h("span", { class: "chip bad" }, `${x.overdue} overdue`) : null,
    x.open - x.overdue > 0 ? h("span", { class: "chip seal" }, `${x.open - x.overdue} open`) : null,
    x.awaiting ? h("span", { class: "chip warn" }, `${x.awaiting} verifying`) : null,
    !x.open && !x.awaiting ? h("span", { class: "small muted" }, "Nothing open") : null);
  const note = (p) => p.code === "CAIO" ? "Custodian of the university's data" : p.code === "AUDITOR" ? "Reads every record" : null;
  const card = (p, cls = "", stats = p.team) => h("button", { class: `org-node ${cls}${p.code === org.me ? " me" : ""}${p.code === "CAIO" ? " custodian" : ""}`, type: "button",
    onclick: () => postDrawer(ctx, org, p), "aria-label": `${p.title}. ${p.holder ? "Held" : "Vacant"}. ${stats.open} open, ${stats.overdue} overdue. Open the post` },
    h("span", { class: "who" }, h("strong", {}, p.title), h("span", { class: "sub" }, note(p) || (p.holder && p.holder !== p.title ? p.holder : p.holder ? "Held" : "Vacant"))), load(stats));
  // The faculties: every post under the Deans (who report to the Dean, Academics).
  const faculties = new Set();
  const under = (c) => (by.get(c)?.children || []).forEach((k) => { faculties.add(k); under(k); });
  org.positions.filter((p) => p.tier === 4).forEach((d) => { faculties.add(d.code); under(d.code); });
  // The tree above the faculties: every post that is not a Dean or below one.
  const node = (p) => {
    const all = p.children.map((c) => by.get(c)).filter((k) => k && !faculties.has(k.code) && k.code !== "AUDITOR");
    // Office staff (the lowest tier under a central officer) are shown together as that office, not one card each.
    const staff = all.filter((k) => k.tier >= 6 && !k.children.length);
    const kids = all.filter((k) => !staff.includes(k));
    const office = staff.length ? h("li", {}, h("div", { class: "org-node office small", role: "group", "aria-label": `${p.short}'s office` },
      h("span", { class: "who" }, h("strong", {}, `${p.title}'s office`)),
      h("ul", {}, staff.map((k) => h("li", {}, h("button", { class: "btn link small", type: "button", onclick: () => postDrawer(ctx, org, k) }, k.title.split(",")[0])))))) : null;
    const statsOf = p.code === "DEAN_ACAD" ? p.own : p.tier >= 6 ? p.own : p.team;
    return h("li", {}, p.code === "PRESIDENT" && by.get("AUDITOR")
      ? h("div", { class: "org-pair" }, card(p, "apex", p.own), h("span", { class: "org-dash", "aria-hidden": "true" }), card(by.get("AUDITOR"), "aside", by.get("AUDITOR").own))
      : card(p, p.tier <= 1 ? "apex" : "", statsOf),
      kids.length || office ? h("ul", {}, kids.map(node), office) : null);
  };
  const top = org.positions.find((p) => !p.reports_to);
  const deans = org.positions.filter((p) => p.tier === 4);
  const desc = (code) => {
    const out = [];
    const walk = (c, depth) => (by.get(c)?.children || []).forEach((k) => { out.push([by.get(k), depth]); walk(k, depth + 1); });
    walk(code, 0);
    return out;
  };
  const pane = inspectorPane({ title: "Seniority", sub: "Lines show who reports to whom; the dashed line is the audit link. Select a post to open it.",
    tabs: [
      { id: "central", label: "University and central offices", render: () => h("div", { class: "stack" },
        h("div", { class: "org-scroll" }, h("ul", { class: "otree" }, node(top))),
        h("p", { class: "small muted" }, "The Chief AI Officer sits under the Registrar beside the Dean, Academics, as custodian of the university's data. The right to assign work to any post is a permission and does not change seniority.")) },
      { id: "faculties", label: `Faculties (${deans.length})`, render: () => h("div", { class: "stack" },
        h("p", { class: "small muted" }, "Each Dean with the Academic Administrator and Coordinators who report through them. The Deans report to the Dean, Academics."),
        h("div", { class: "org-grid faculties" }, deans.map((d) => h("div", { class: "org-unit" }, card(d, "dean"),
          h("ul", { class: "org-staff" }, desc(d.code).map(([k, depth]) => h("li", { class: `depth-${depth}` }, card(k, "small", k.own)))))))) },
    ] });
  pane.classList.add("sections");
  return h("div", { class: "workbench single" }, pane);
}

function postDrawer(ctx, org, p) {
  const others = org.positions.filter((x) => x.code !== p.code);
  const parts = [
    p.custodian ? h("p", { class: "notice seal" }, "Custodian of the university's data: keeps the dataset catalogue, data quality, access and privacy rules and the audit of AI drafting. May assign work to any post; reports to the Registrar.") : null,
    h("dl", { class: "kv" },
      h("dt", {}, "Post"), h("dd", {}, p.title),
      h("dt", {}, "Held by"), h("dd", {}, p.holder ? `${p.holder} (${p.holder_login})` : h("span", { class: "chip warn" }, "Vacant")),
      h("dt", {}, "Reports to"), h("dd", {}, p.reports_to ? org.positions.find((x) => x.code === p.reports_to)?.title : "No one: the head of the university"),
      h("dt", {}, "Its own tasks"), h("dd", {}, `${p.own.open} open, ${p.own.overdue} overdue, ${p.own.awaiting} being verified`),
      h("dt", {}, "With its team"), h("dd", {}, `${p.team.open} open, ${p.team.overdue} overdue, ${p.team.awaiting} being verified, ${p.team.closed_30} closed in 30 days`),
      p.bodies?.length ? [h("dt", {}, "Statutory bodies"), h("dd", {}, h("ul", { class: "plain" }, p.bodies.map((b) => h("li", {}, `${b.body}: ${b.role}`))))] : null,
      p.stewards?.length ? [h("dt", {}, "Data steward of"), h("dd", {}, h("ul", { class: "plain" }, p.stewards.map((x) => h("li", {}, x))))] : null),
    canAssign(ctx.user) ? h("div", { class: "actions" }, h("button", { class: "btn primary", type: "button", onclick: () => { closeDrawer(); openDispatch({ to: p.code }); } }, "Assign a task to this post")) : null,
  ];
  if (org.can_edit && p.reports_to) {
    const sel = h("select", { name: "reports_to" }, others.map((x) => h("option", { value: x.code, selected: x.code === p.reports_to }, x.title)));
    parts.push(h("form", { class: "form", onsubmit: async (e) => {
      e.preventDefault();
      try { await api(`/api/org/positions/${p.code}`, { method: "PUT", body: { reports_to: sel.value } }); toast("Reporting line changed. The ledger records it."); ctx.reload(); }
      catch (err) { toast(err.message, "bad"); }
    } }, field("Change the reporting line", sel, "Open tasks keep their recorded path; new reports follow the new line."), h("div", {}, h("button", { class: "btn", type: "submit" }, "Save the reporting line"))));
  }
  drawer(p.short, h("div", { class: "stack-lg" }, parts), { subtitle: p.title });
}

// ------------------------------------------------ one task
export async function openTask(ctx, id) {
  const r = await taskDetail(ctx, id, () => { openTask(ctx, id); window.dispatchEvent(new HashChangeEvent("hashchange")); });
  if (!r) return;
  drawer(r.t.title, r.el, { subtitle: r.subtitle, wide: true, focusClose: true });
}

// One task, as an element: used in the drawer and, inline, in the inbox's reading pane (12.18).
export async function taskDetail(ctx, id, onChanged) {
  let t;
  try { t = await api(`/api/tasks/${id}`); } catch (err) { toast(err.message, "bad"); return null; }
  const refresh = () => onChanged?.();
  const act = async (path, body, msg) => {
    try { await api(`/api/tasks/${id}/${path}`, { method: "POST", body }); toast(msg); refresh(); }
    catch (err) { toast(err.message, "bad"); }
  };

  // The reporting line as a spine: who did it, who verifies (in order), who is told, who closes, who countersigns.
  const stepsBy = new Map(t.steps.map((s) => [s.position, s]));
  const pathRows = (t.steps.length ? t.steps.map((s) => ({ code: s.position, kind: s.kind, short: s.short, holder: s.holder, s }))
    : t.planned_path.map((p) => ({ ...p, s: null })));
  const reported = !["assigned", "in_progress", "returned", "withdrawn"].includes(t.state);
  const spine = h("ol", { class: "spine", "aria-label": "Reporting line" },
    h("li", { class: reported ? "done" : t.state === "returned" ? "back" : "now" },
      h("span", { class: "node" }, icon(reported ? "check" : "user", 14)),
      h("span", { class: "who" }, h("strong", {}, t.assignee.short), h("span", { class: "sub" }, reported ? `Reported complete${t.reported_at ? ` ${fmtTime(t.reported_at)}` : ""}` : t.state === "returned" ? "Returned for changes" : `Doing it: ${t.progress}%`)),
      h("span", { class: "when" }, "")),
    pathRows.map((r) => {
      const st = r.s?.state;
      const cls = st === "verified" ? "done" : st === "pending" ? "now" : st === "returned" ? "back" : r.kind === "inform" ? "told" : "";
      return h("li", { class: cls },
        h("span", { class: "node" }, icon(st === "verified" ? "check" : r.kind === "inform" ? "eye" : st === "returned" ? "undo" : "up", 14)),
        h("span", { class: "who" }, h("strong", {}, r.short),
          h("span", { class: "sub" }, r.kind === "inform" ? (st ? "Told it was reported" : "Will be told") : st === "verified" ? `Verified${r.s.at ? ` ${fmtTime(r.s.at)}` : ""}${r.s.note ? `: ${r.s.note}` : ""}`
            : st === "pending" ? "Verifying now" : st === "returned" ? `Returned: ${r.s.note}` : "Verifies after the post below")),
        h("span", { class: "when" }, ""));
    }),
    h("li", { class: t.closed_by ? "done" : t.state === "verified" ? "now" : "" },
      h("span", { class: "node" }, icon(t.closed_by ? "check" : "flag", 14)),
      h("span", { class: "who" }, h("strong", {}, t.assigner_short), h("span", { class: "sub" }, t.closed_by ? `${t.four_eyes ? "Signed" : "Closed"} ${fmtTime(t.closed_at)}` : "Closes it once verified"))),
    t.four_eyes ? h("li", { class: t.countersigned_by ? "done" : t.closed_by ? "now" : "" },
      h("span", { class: "node" }, icon(t.countersigned_by ? "check" : "seal", 14)),
      h("span", { class: "who" }, h("strong", {}, t.countersigned_by ? `Countersigned by ${t.countersigned_by}` : "A second senior officer"),
        h("span", { class: "sub" }, t.countersigned_by ? fmtTime(t.countersigned_at) : "Countersigns to close"))) : null);

  const actions = [];
  if (t.can.progress) {
    const range = h("input", { type: "range", min: 0, max: 95, step: 5, value: Math.min(95, t.progress), "aria-label": "Progress" });
    const out = h("output", { class: "num", style: { minWidth: "44px" } }, `${Math.min(95, t.progress)}%`);
    range.addEventListener("input", () => { out.textContent = `${range.value}%`; });
    const note = h("input", { maxlength: 300, placeholder: "What has been done so far (optional)" });
    actions.push(h("section", { class: "stack" }, h("h3", {}, "Record progress"),
      h("div", { class: "row" }, h("div", { class: "grow" }, range), out), note,
      h("div", {}, h("button", { class: "btn", type: "button", onclick: () => act("progress", { progress: Number(range.value), note: note.value || null }, "Progress recorded.") }, "Save progress"))));
  }
  if (t.can.report) {
    const note = h("textarea", { rows: 3, maxlength: 2000, placeholder: "What was done, and where the evidence is." });
    actions.push(h("section", { class: "stack" }, h("h3", {}, "Report it complete"),
      h("p", { class: "small muted" }, t.planned_path.some((p) => p.kind === "verify") ? `It then goes to ${t.planned_path.filter((p) => p.kind === "verify").map((p) => p.short).join(", then ")} to verify.` : "It then goes straight to the officer who assigned it."),
      note, h("div", {}, h("button", { class: "btn primary", type: "button", onclick: () => act("report", { note: note.value }, "Reported. It is now with your supervisor to verify.") }, "Report complete"))));
  }
  if (t.can.verify) {
    const note = h("textarea", { rows: 2, maxlength: 500, placeholder: "A note for the record (required if you return it)" });
    actions.push(h("section", { class: "stack" }, h("h3", {}, "Verify the report"),
      t.outcome ? h("blockquote", { class: "note" }, h("p", {}, t.outcome)) : null, note,
      h("div", { class: "actions" },
        h("button", { class: "btn ok", type: "button", onclick: () => act("verify", { decision: "verified", note: note.value || null }, "Verified. It moves up the line.") }, icon("check", 16), "Verify and pass it up"),
        h("button", { class: "btn danger", type: "button", onclick: () => act("verify", { decision: "returned", note: note.value }, "Returned to the assignee with your note.") }, "Return with a note"))));
  }
  if (t.can.close || t.can.countersign) {
    const note = h("input", { maxlength: 300, placeholder: "A closing note (optional)" });
    actions.push(h("section", { class: "stack" }, h("h3", {}, t.can.countersign ? "Countersign" : "Close the task"),
      t.outcome ? h("blockquote", { class: "note" }, h("p", {}, t.outcome)) : null,
      h("p", { class: "small muted" }, t.can.countersign ? `Signed by ${t.closed_by}. Your countersignature closes it, and both signatures go into the ledger.`
        : t.four_eyes ? "Your signature is the first of two; a second senior officer countersigns to close it." : "Closing accepts the work. Everyone on the reporting line is told."),
      note, h("div", {}, h("button", { class: "btn seal", type: "button", onclick: () => act(t.can.countersign ? "countersign" : "close", { note: note.value || null },
        t.can.countersign ? "Countersigned and closed." : t.four_eyes ? "Signed. It now waits for a countersignature." : "Closed.") }, icon("seal", 16), t.can.countersign ? "Countersign and close" : t.four_eyes ? "Sign to close" : "Close the task"))));
  }
  if (t.can.withdraw) {
    actions.push(h("details", { class: "fold" }, h("summary", {}, "Withdraw this task"),
      h("div", { class: "stack", style: { marginTop: "8px" } }, h("p", { class: "small muted" }, "Withdrawing keeps the task and its history; it leaves everyone's open list."),
        h("div", {}, h("button", { class: "btn danger", type: "button", onclick: () => act("withdraw", { note: "Withdrawn by the assigner" }, "Withdrawn.") }, "Withdraw the task")))));
  }

  const stepper = h("div", { class: "stages-box" }, phaseStepper(t));
  const head = h("div", { class: "row" }, stateChip(t), PRIORITY[t.priority] ? h("span", { class: `chip ${PRIORITY[t.priority][1]}` }, PRIORITY[t.priority][0]) : null,
    t.four_eyes ? h("span", { class: "chip seal" }, icon("seal", 14), "Countersignature") : null, dueChip(t.due_on, t.state === "closed"));
  const body = h("div", { class: "stack-lg" },
    head,
    h("dl", { class: "kv" },
      h("dt", {}, "Assigned to"), h("dd", {}, t.assignee.title, t.assignee.holder && t.assignee.holder !== t.assignee.title ? h("span", { class: "sub" }, t.assignee.holder) : null),
      h("dt", {}, "Assigned by"), h("dd", {}, t.assigner_short, h("span", { class: "sub" }, fmtTime(t.created_at))),
      h("dt", {}, "Due on"), h("dd", {}, fmtDate(t.due_on)),
      t.link_label ? [h("dt", {}, "Answers to"), h("dd", {}, t.link_label)] : null,
      t.detail ? [h("dt", {}, "Notes"), h("dd", { class: "prose" }, t.detail)] : null,
      h("dt", {}, "Progress"), h("dd", {}, h("div", { class: "row" }, h("div", { class: "grow" }, meter(t.progress, t.state === "closed" ? "ok" : t.overdue ? "bad" : "")), h("span", { class: "num" }, `${t.progress}%`))),
      t.outcome ? [h("dt", {}, "Reported"), h("dd", { class: "prose" }, t.outcome)] : null),
    stepper,
    h("section", { class: "stack" }, h("h3", {}, tr("Reporting line")), spine,
      h("p", { class: "small muted" }, `The task belongs to the post, not the person: if the ${t.assignee.short} changes hands, it stays on that post's list with its history.`)),
    ...actions,
    h("details", { class: "fold" }, h("summary", {}, `History in the ledger (${t.history.length} entries)`),
      h("ul", { class: "plain", style: { marginTop: "8px" } }, t.history.map((e) => h("li", {},
        h("div", { class: "row between" }, h("strong", { style: { fontWeight: 600 } }, ACTION[e.action] || e.action), h("span", { class: "small muted" }, fmtTime(e.at))),
        h("span", { class: "small muted" }, `By ${e.actor}${e.payload.note ? `. ${e.payload.note}` : ""}. Entry #${e.seq}, `), hashText(e.entry_hash, e.entry_hash.slice(0, 16)))))));
  return { t, el: body, subtitle: `Task ${t.id}. ${stateLabel(t)}${t.with ? `, with ${t.with.code ? t.with.short : t.with.short.toLowerCase()} ${t.with.why}` : ""}.` };
}

// The life of a task as phases, each with when it happened and how long it took; the open phase counts its wait.
const span = (a, b) => {
  const ms = new Date(b) - new Date(a);
  if (!(ms >= 0)) return "";
  const hrs = ms / 3.6e6;
  return hrs < 1 ? "<1 h" : hrs < 48 ? `${Math.round(hrs)} h` : `${Math.round(hrs / 24)} d`;
};
function phaseStepper(t) {
  const at = (action) => t.history.find((e) => e.action === action)?.at;
  const last = (action) => [...t.history].reverse().find((e) => e.action === action)?.at;
  const phases = t.state === "returned" ? [
    { label: "Assigned", at: t.created_at },
    { label: "Reported", at: at("task.reported") },
    { label: "Returned", at: last("task.returned"), back: true },
    { label: "Reworking", at: null },
    { label: "Verified", at: null },
    { label: t.four_eyes ? "Signed" : "Closed", at: null },
    { label: "Sealed", at: null },
  ] : [
    { label: "Assigned", at: t.created_at },
    { label: "In progress", at: at("task.progress") || (["reported", "verified", "closed"].includes(t.state) ? t.reported_at : null) },
    { label: "Reported", at: last("task.reported") },
    { label: t.steps.some((x) => x.kind === "verify") || t.planned_path.some((x) => x.kind === "verify") ? "Verified" : "Ready to close",
      at: ["verified", "closed"].includes(t.state) ? (last("task.verified") || last("task.reported")) : null },
    { label: t.four_eyes ? "Signed" : "Closed", at: t.four_eyes ? last("task.signed") : t.closed_at },
    t.four_eyes ? { label: "Countersigned", at: t.countersigned_at } : null,
    { label: "Sealed", at: t.state === "closed" ? t.closed_at : null },
  ].filter(Boolean);
  const now = new Date().toISOString();
  const cur = phases.findIndex((p) => !p.at);
  return h("ol", { class: "phases", "aria-label": "Stages of this task" }, phases.map((p, i) => {
    const prev = phases.slice(0, i).reverse().find((x) => x.at)?.at;
    const state = p.back ? "back" : p.at ? "done" : i === cur && t.state !== "withdrawn" ? "now" : "";
    return h("li", { class: state },
      h("span", { class: "dot", "aria-hidden": "true" }, p.back ? icon("undo", 12) : p.at ? icon("check", 12) : null),
      h("span", { class: "ph-label" }, p.label),
      h("span", { class: "ph-when" }, p.at ? new Date(p.at).toLocaleDateString("en-GB", { day: "numeric", month: "short" }) : state === "now" && prev ? `Waiting ${span(prev, now)}` : ""),
      p.at && prev && i ? h("span", { class: "ph-took" }, `took ${span(prev, p.at)}`) : null);
  }));
}

// ------------------------------------------------ notifications
export async function openNotifications({ onRead } = {}) {
  let n;
  try { n = await api("/api/notifications"); } catch (err) { toast(err.message, "bad"); return; }
  const readAll = h("button", { class: "btn small", type: "button", disabled: !n.unread, onclick: async () => {
    await api("/api/notifications/read", { method: "POST", body: {} }); onRead?.(); openNotifications({ onRead });
  } }, "Mark all as read");
  drawer("Notifications", h("div", { class: "stack" },
    h("div", { class: "row between" }, h("span", { class: "small muted" }, n.unread ? `${n.unread} unread` : "All read"), readAll),
    n.items.length ? h("ul", { class: "notes-list" }, n.items.map((x) => h("li", { class: x.read_at ? "" : "unread" },
      h("a", { href: x.route, onclick: async () => { if (!x.read_at) { await api("/api/notifications/read", { method: "POST", body: { ids: [x.id] } }); onRead?.(); } } },
        h("span", { class: "pip", "aria-hidden": "true" }),
        h("span", { style: { minWidth: 0 } }, h("strong", {}, x.title), x.body ? h("span", { class: "sub" }, x.body) : null),
        h("span", { class: "small muted nowrap" }, fmtTime(x.created_at))))))
      : empty("No notifications.", "You are told here when work is assigned to your post, reported to you for verification, returned or closed.")),
    { subtitle: "Addressed to your post, so they reach whoever holds it." });
}

export { STATE };
