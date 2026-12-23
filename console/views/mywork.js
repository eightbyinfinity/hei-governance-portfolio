// Inbox (13.2): unified, categorized and paginated queuePane workbench.
// Replaces long vertical scroll stacks with urgency buckets (Overdue, This week, Later, Other terms, Warnings),
// search, type filters, 12-item pagination, and a live side inspector.
import { t } from "../i18n.js";
import { api, dueChip, empty, figures, fmtDate, h, icon, pageHead, src } from "../ui.js";
import { inspectorPane, kv, queuePane, strip, workbench } from "../kit.js";

const plus = (iso, days) => {
  const d = new Date(`${iso}T00:00:00`);
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
};

const KIND_NAME = {
  signature: "Signature",
  task: "Task",
  verify: "Verification",
  directive: "Directive",
  approval: "Review",
  action: "Action taken",
  deadline: "Deadline",
  duty: "Statutory duty",
  warning: "Early warning",
};

const SEV_CHIP = { high: ["High risk", "bad"], medium: ["Attention", "warn"], low: ["Notice", "seal"] };

export async function myWorkView(ctx) {
  const [w, a] = await Promise.all([api("/api/mywork"), api("/api/warnings").catch(() => [])]);
  const today = w.today || new Date().toISOString().slice(0, 10);
  const weekEnd = plus(today, 7);
  const lensYear = ctx.lens?.year;

  const isOtherTerm = (i) => !!(lensYear && i.term?.year && i.term.year !== lensYear);
  const bucketOf = (i) => {
    if (i.kind === "warning") return "warning";
    if (isOtherTerm(i)) return "other";
    if (i.due && i.due < today) return "overdue";
    if (i.due && i.due <= weekEnd) return "week";
    return "later";
  };

  const workItems = (w.items || []).map((i, idx) => ({
    ...i,
    _id: `w:${idx}:${i.kind}:${i.title.slice(0, 24)}`,
    _bucket: bucketOf(i),
    _otherTerm: isOtherTerm(i),
  }));
  const warnList = Array.isArray(a) ? a : a?.warnings || [];
  const warningItems = warnList.map((x, idx) => ({
    kind: "warning",
    title: x.title,
    detail: x.detail,
    due: x.data?.due_on || x.data?.next_due || null,
    action: "Inspect rule",
    route: x.route,
    severity: x.severity,
    rule: x.rule,
    office: x.office,
    _id: `a:${idx}:${x.code}`,
    _bucket: "warning",
    _otherTerm: false,
  }));

  const all = [...workItems, ...warningItems];
  const counts = {
    all: all.length,
    overdue: all.filter((x) => x._bucket === "overdue").length,
    week: all.filter((x) => x._bucket === "week").length,
    later: all.filter((x) => x._bucket === "later").length,
    other: all.filter((x) => x._bucket === "other").length,
    warning: all.filter((x) => x._bucket === "warning").length,
  };

  const BUCKETS = [
    ["all", "All", counts.all],
    ["overdue", "Overdue", counts.overdue],
    ["week", "Due this week", counts.week],
    ["later", "Later & Ongoing", counts.later],
    ["other", "Other terms", counts.other],
    ["warning", "Early warnings", counts.warning],
  ];

  // Default to the requested bucket via ?bucket= (or overdue when present, else all).
  let activeBucket = BUCKETS.some(([k]) => k === ctx.query.bucket) ? ctx.query.bucket
    : counts.overdue ? "overdue" : "all";
  let pickedKey = ctx.query.item || null;

  const syncUrl = () => {
    const q = {};
    if (activeBucket) q.bucket = activeBucket;
    if (pickedKey) q.item = pickedKey;
    const next = ctx.href("inbox", q);
    if (location.hash !== next) history.replaceState(null, "", next);
  };

  const bucketPills = h("div", { class: "pill-tabs", role: "tablist", "aria-label": "Inbox buckets" });
  let queue;
  let bench;

  const filteredItems = () => activeBucket === "all" ? all : all.filter((x) => x._bucket === activeBucket);

  function renderPills() {
    bucketPills.replaceChildren(...BUCKETS.map(([k, label, n]) => h("button", {
      type: "button",
      class: `pill-tab${activeBucket === k ? " active" : ""}${k === "overdue" && n ? " urgent" : ""}`,
      role: "tab",
      "aria-selected": String(activeBucket === k),
      onclick: () => {
        activeBucket = k;
        pickedKey = null;
        renderPills();
        if (queue?.refresh) queue.refresh(filteredItems());
        bench?.show(overviewPane());
        syncUrl();
      },
    }, t(label), " ", h("span", { class: "pt-count" }, String(n)))));
  }
  renderPills();

  const kindsPresent = [...new Set(all.map((x) => x.kind))];
  const orderWeight = { overdue: 0, week: 1, later: 2, other: 3, warning: 4 };

  queue = queuePane({
    title: "Your queue",
    note: `${w.role_label}. ${counts.overdue} overdue, ${w.summary.signatures} signatures.`,
    pageSize: 12,
    items: filteredItems(),
    key: (x) => x._id,
    searchLabel: "Search items, warnings or resolutions",
    text: (x) => `${x.title} ${x.detail || ""} ${x.rule || ""} ${KIND_NAME[x.kind] || x.kind} ${x.term?.year || ""}`,
    filters: [
      { id: "kind", label: "Types", all: "Every type",
        options: kindsPresent.map((k) => [k, KIND_NAME[k] || k]),
        test: (x, v) => x.kind === v },
    ],
    sort: [
      { id: "urgency", label: "Most urgent first", by: (x, y) => (orderWeight[x._bucket] - orderWeight[y._bucket]) || String(x.due || "9").localeCompare(String(y.due || "9")) },
      { id: "title", label: "Title, A to Z", by: (x, y) => x.title.localeCompare(y.title) },
    ],
    row: (x) => {
      const chips = [h("span", { class: "chip" }, KIND_NAME[x.kind] || x.kind)];
      if (x.kind === "warning") {
        const [sl, sk] = SEV_CHIP[x.severity] || ["Notice", ""];
        chips.push(h("span", { class: `chip ${sk}` }, sl));
      } else if (x._otherTerm && x.term?.year) {
        chips.push(h("span", { class: "chip" }, x.term.year));
      }
      return {
        meta: chips,
        title: x.title,
        aside: x.due ? dueChip(x.due) : (x.kind === "warning" ? null : h("span", { class: "chip seal" }, "Needs action")),
        sub: x.detail || x.rule || "",
        tone: x._bucket === "overdue" || x.severity === "high" ? "bad" : x._bucket === "week" || x.severity === "medium" ? "warn" : "",
      };
    },
    empty: empty("Nothing waits in this filter.", "Switch bucket tabs above or check another academic term in the top ribbon."),
    onPick: (x) => {
      pickedKey = x ? x._id : null;
      syncUrl();
      bench.show(x ? itemPane(x) : overviewPane());
    },
  });

  function itemPane(x) {
    const chips = [h("span", { class: "chip" }, KIND_NAME[x.kind] || x.kind)];
    if (x.due) chips.push(dueChip(x.due));
    if (x.term?.year) chips.push(h("span", { class: "chip" }, `${x.term.year}${x.term.semester && x.term.semester !== "year" ? `, ${x.term.semester}` : ""}`));
    if (x.kind === "warning" && x.severity) {
      const [sl, sk] = SEV_CHIP[x.severity] || ["Notice", ""];
      chips.push(h("span", { class: `chip ${sk}` }, sl));
    }
    return inspectorPane({
      title: x.title,
      sub: x.detail || x.rule || "Action item on your desk.",
      back: () => queue.clear(),
      chips,
      actions: x.route ? [h("a", { class: "btn primary small", href: x.route }, icon("arrow", 16), x.action || "Open workflow")] : [],
      tabs: [{ id: "d", label: "Details", render: () => h("div", { class: "stack-lg" },
        kv([
          ["Category", KIND_NAME[x.kind] || x.kind],
          ["Urgency bucket", ({ overdue: "Overdue", week: "Due within 7 days", later: "Scheduled / Ongoing", other: "Other academic term", warning: "Institutional warning" })[x._bucket]],
          ["Due date", x.due ? fmtDate(x.due) : "No fixed date"],
          ["Owning office", x.office ? ctx.officeName(x.office) : null],
          ["Academic term", x.term?.year ? `${x.term.year} (${x.term.semester || "year"})` : null],
          ["Rule / Basis", x.rule || null],
        ]),
        x.route ? h("div", { class: "actions" }, h("a", { class: "btn primary", href: x.route }, x.action || "Open and act")) : null) }],
    });
  }

  function overviewPane() {
    return inspectorPane({
      title: t("Desk summary"),
      sub: `Today is ${fmtDate(today)}. Pick any row on the left to inspect it, or switch bucket pills above to isolate overdue work immediately.`,
      tabs: [{ id: "o", label: "Overview", render: () => h("div", { class: "stack-lg" },
        strip([
          { label: t("Overdue"), value: String(counts.overdue), tone: counts.overdue ? "bad" : "ok" },
          { label: t("Due this week"), value: String(counts.week), tone: counts.week ? "warn" : "" },
          { label: t("Signatures"), value: String(w.summary.signatures || 0) },
          { label: "Reviews", value: String(w.summary.approvals || 0) },
        ]),
        w.upcoming?.length ? h("div", { class: "wb-section" }, h("h3", {}, t("Next council sittings")),
          h("ul", { class: "plain-list" }, w.upcoming.slice(0, 5).map((m) =>
            h("li", {}, h("a", { href: ctx.href(`councils/sitting/${m.id}`) }, `${m.body}, sitting ${m.number}`), ` — ${fmtDate(m.scheduled_for)}`)))) : null,
        w.duties?.length ? h("div", { class: "wb-section" }, h("h3", {}, t("Statutory calendar ahead (90 days)")),
          h("ul", { class: "plain-list" }, w.duties.slice(0, 6).map((d) =>
            h("li", {}, h("a", { href: ctx.href("compliance/calendar", { open: d.id }) }, d.title), ` — due ${fmtDate(d.next_due)}`)))) : null,
        h("div", { class: "actions" },
          all[0] ? h("button", { class: "btn primary small", type: "button", onclick: () => queue.pick(all[0]._id, true) }, "Inspect top priority") : null,
          h("a", { class: "btn small", href: ctx.href("quality/directives") }, t("Directives")),
          h("a", { class: "btn small", href: ctx.href("brief") }, t("Executive brief")))) }],
    });
  }

  bench = workbench(queue, overviewPane());
  if (pickedKey) setTimeout(() => queue.pick(pickedKey), 0);
  return h("div", { class: "page bench inbox-page" },
    pageHead(t("Inbox"), `${w.role_label}. Choose a bucket, then an item to act on it.`,
      [h("a", { class: "btn small", href: ctx.href("team") }, t("Team & tasks"))]),
    figures([
      { value: String(counts.overdue), label: t("Overdue items"), meta: ["Immediate attention required"], kind: counts.overdue ? "bad" : "ok" },
      { value: String(counts.week), label: t("Due in 7 days"), meta: [`${w.summary.due_14 || 0} within 14 days`], kind: counts.week ? "warn" : "" },
      { value: String((w.summary.signatures || 0) + (w.summary.approvals || 0)), label: t("Signatures & approvals"), meta: [`${w.summary.signatures || 0} minutes, ${w.summary.approvals || 0} reviews`] },
      { value: String(counts.warning), label: t("Early warnings"), meta: ["Live statutory alerts"] },
    ]),
    bucketPills,
    bench.el);
}
