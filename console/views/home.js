// Home (13.2): the institution at a glance, without scrollboxes or clipped cards.
// Shows the role's immediate queue, filtered and paged in place, school-by-school progress,
// early warnings, and the upcoming statutory horizon for the year and school selected in the ribbon.
import { t } from "../i18n.js";
import { startExecutiveTour } from "./portfolio.js";
import { api, dueChip, empty, figures, fmtDate, h, icon, meter, pageHead, toast } from "../ui.js";

const addDays = (iso, n) => {
  const d = new Date(`${iso}T00:00:00`);
  d.setDate(d.getDate() + n);
  return d.toISOString().slice(0, 10);
};

const SEV_KIND = { high: "bad", medium: "warn", low: "seal" };
const KIND_LABEL = {
  signature: "Signature",
  task: "Task",
  verify: "To verify",
  directive: "Directive",
  approval: "Review",
  action: "Action taken",
  deadline: "Deadline",
  duty: "Statutory duty",
};

export async function homeView(ctx) {
  const [d, w, a, pulse, brief] = await Promise.all([
    api(`/api/home?${ctx.lensQuery()}`),
    api("/api/mywork"),
    api("/api/warnings").catch(() => []),
    api("/api/system/pulse").catch(() => null),
    api("/api/brief").catch(() => null),
  ]);

  const today = w.today || new Date().toISOString().slice(0, 10);
  const weekEnd = addDays(today, 7);
  const semesterName = d.lens.semester === "odd" ? t("Odd, July to December")
    : d.lens.semester === "even" ? t("Even, January to June") : t("Whole year");
  const stateLabel = d.state === "published" ? t("Published figures")
    : d.state === "future" ? t("Not started") : t("Live registers");
  const lensLabel = [
    d.lens.year || ctx.terms?.current?.year,
    semesterName,
    ctx.scope ? ctx.facultyName(ctx.scope) : t("Whole university"),
  ].filter(Boolean).join(", ") + `. ${stateLabel}, seen as ${ctx.user.role_label}.`;

  const items = w.items || [];
  const overdueItems = items.filter((i) => i.due && i.due < today);
  const weekItems = items.filter((i) => i.due && i.due >= today && i.due <= weekEnd);
  const reviewItems = items.filter((i) => ["signature", "approval", "verify"].includes(i.kind));

  const actions = [
    h("a", { class: "btn primary", href: ctx.href("inbox") },
      icon("inbox", 18), items.length ? `${t("Inbox")} (${items.length})` : t("Inbox")),
    ctx.user.role !== "auditor" && (ctx.user.role === "caio" || (ctx.user.post && ctx.user.post.tier < 6))
      ? h("a", { class: "btn", href: ctx.href("intake") }, icon("shield", 16), t("Data & checkpoints"))
      : null,
    h("button", { class: "btn", type: "button", onclick: () => startExecutiveTour() }, icon("play", 16), t("Executive tour")),
    ctx.user.demo || ["caio", "registrar", "chair", "iqac", "auditor"].includes(ctx.user.role)
      ? h("a", { class: "btn", href: "#/portfolio" }, t("Walkthrough"))
      : null,
  ].filter(Boolean);

  // ---------------- Interactive, paged Needs-a-Decision card (replaces tall scrolling stacks)
  const BUCKETS = [
    ["all", "All", items],
    ["overdue", "Overdue", overdueItems],
    ["week", "This week", weekItems],
    ["review", "Signatures & reviews", reviewItems],
  ];
  let bucket = overdueItems.length ? "overdue" : "all";
  let page = 0;
  const PER_PAGE = 5;

  const filterBar = h("div", { class: "pill-tabs", role: "tablist", "aria-label": "Filter urgent items" });
  const queueList = h("div", { class: "home-queue-list" });
  const pagerBar = h("div", { class: "home-pager" });

  function renderQueue() {
    const active = BUCKETS.find(([k]) => k === bucket) || BUCKETS[0];
    const list = active[2];
    const pages = Math.max(1, Math.ceil(list.length / PER_PAGE));
    if (page >= pages) page = pages - 1;
    const slice = list.slice(page * PER_PAGE, (page + 1) * PER_PAGE);

    filterBar.replaceChildren(...BUCKETS.map(([k, label, arr]) => h("button", {
      type: "button",
      class: `pill-tab${bucket === k ? " active" : ""}${k === "overdue" && arr.length ? " urgent" : ""}`,
      role: "tab",
      "aria-selected": String(bucket === k),
      onclick: () => { bucket = k; page = 0; renderQueue(); },
    }, t(label), " ", h("span", { class: "pt-count" }, String(arr.length)))));

    if (!slice.length) {
      queueList.replaceChildren(empty(
        bucket === "overdue" ? "Nothing is overdue on your desk." : "Nothing waiting in this filter.",
        items.length ? "Choose another category above or open the full Inbox." : "Assigned directives, resolution actions and signatures will appear here."
      ));
    } else {
      queueList.replaceChildren(...slice.map((i) => {
        const isLate = i.due && i.due < today;
        const termTag = i.term?.year && ctx.lens?.year && i.term.year !== ctx.lens.year
          ? h("span", { class: "chip" }, i.term.year) : null;
        return h("a", { class: `home-q-item${isLate ? " is-late" : ""}`, href: i.route || ctx.href("inbox") },
          h("div", { class: "hq-main" },
            h("div", { class: "hq-meta" },
              h("span", { class: "chip" }, KIND_LABEL[i.kind] || i.kind),
              termTag,
              i.due ? dueChip(i.due) : h("span", { class: "chip seal" }, "Needs action")),
            h("strong", { class: "hq-title" }, i.title),
            i.detail ? h("p", { class: "hq-sub" }, i.detail) : null),
          h("span", { class: "btn small hq-go" }, i.action || "Open"));
      }));
    }

    pagerBar.replaceChildren(
      list.length > PER_PAGE ? h("div", { class: "row", style: { gap: "6px" } },
        h("button", { class: "btn small", type: "button", disabled: page === 0, onclick: () => { page--; renderQueue(); } }, t("Previous")),
        h("span", { class: "small muted" }, `${t("Page")} ${page + 1} / ${pages}`),
        h("button", { class: "btn small", type: "button", disabled: page + 1 >= pages, onclick: () => { page++; renderQueue(); } }, t("Next")))
        : h("span", { class: "small muted" }, list.length ? `${list.length} ${list.length === 1 ? "item" : "items"}` : t("Clear")),
      h("a", { class: "btn link small", href: ctx.href("inbox") }, t("Open full Inbox"), icon("chevron", 14)));
  }
  renderQueue();

  // ---------------- Schools scorecard (interactive filter click)
  const schoolRows = (d.schools || []).filter((s) => s.code !== "CENT" || s.total > 0);
  const warnings = (Array.isArray(a) ? a : a?.warnings || []).slice(0, 4);

  // ---------------- Statutory horizon (sittings + duties combined without cramping)
  const horizon = [
    ...(w.upcoming || []).slice(0, 4).map((m) => ({
      kind: "Sitting",
      title: `${m.body}, sitting ${m.number}`,
      date: m.scheduled_for,
      meta: `Quorum ${m.quorum_required} of ${m.member_count}`,
      href: ctx.href(`councils/sitting/${m.id}`),
    })),
    ...(d.duties?.items || []).slice(0, 4).map((du) => ({
      kind: "Statutory duty",
      title: du.title,
      date: du.next_due,
      meta: ctx.officeName(du.office),
      href: ctx.href("compliance/calendar", { open: du.id }),
    })),
  ].sort((x, y) => String(x.date).localeCompare(String(y.date))).slice(0, 6);

  const resPct = d.decisions.total ? Math.round((100 * d.decisions.closed) / d.decisions.total) : 0;
  const figPct = d.figures.used ? Math.round((100 * d.figures.recorded) / d.figures.used) : 0;
  const qData = d.quality || {};
  const nepPct = qData.nep_total ? Math.round((100 * (qData.nep_ready || 0)) / qData.nep_total) : 0;

  const pulseEl = (() => {
    if (!pulse || pulse.schedule?.auto_banner === false) return null;
    const br = pulse.brief || {};
    const sc = pulse.schedule || {};
    const tone = br.overall_state === "clear" ? "ok" : br.overall_state === "action_needed" ? "bad" : "warn";
    const recs = (br.recommendations || []).slice(0, 3);
    const box = h("section", { class: `panel pulse-banner is-${tone}` },
      h("div", { class: "pulse-top" },
        h("div", { class: "pulse-title-wrap" },
          h("span", { class: `chip ${tone === "ok" ? "heritage" : tone}` }, tone === "ok" ? "Verified clear" : (br.state_label || "Watch")),
          h("strong", {}, t("Proactive pulse")),
          h("span", { class: "small muted" }, `${sc.cadence || "weekly"} cadence · ${sc.horizon_days || 21}-day lookahead · next ${fmtDate(sc.next_due_on || today)}`)),
        h("div", { class: "pulse-actions" },
          h("button", { class: "btn small", type: "button", onclick: async (e) => {
            const btn = e.currentTarget;
            btn.disabled = true;
            try { await api("/api/system/pulse/run", { method: "POST", body: { note: "Quick Home review" } }); toast("Self-audit brief updated and stamped to ledger."); ctx.reload(); }
            catch (err) { toast(err.message, "bad"); btn.disabled = false; }
          } }, "Run self-audit"),
          h("a", { class: "btn small", href: ctx.href("system/pulse") }, "Cadence setup"))),
      recs.length ? h("div", { class: "pulse-recs" }, recs.map((r) =>
        h("a", { class: `pulse-rec prio-${r.priority}`, href: r.route || "#/system/pulse" },
          h("span", { class: "pr-src" }, r.source),
          h("strong", { class: "pr-txt" }, r.title),
          h("span", { class: "pr-go" }, "Open →")))) : null);
    return box;
  })();

  return h("div", { class: "page home-page" },
    pageHead(t("The institution at a glance"), lensLabel, actions),
    figures([
      {
        value: String(items.length),
        label: t("Waiting on your desk"),
        delta: overdueItems.length ? `${overdueItems.length} overdue` : "Clear",
        deltaKind: overdueItems.length ? "bad" : "heritage",
        meta: [overdueItems.length ? `${overdueItems.length} overdue` : "None overdue", `${w.summary?.signatures || 0} signatures, ${w.summary?.approvals || 0} reviews`],
        href: ctx.href("inbox"),
        kind: overdueItems.length ? "bad" : "",
      },
      {
        value: `${d.decisions.closed} of ${d.decisions.total}`,
        label: t("Resolutions acted on"),
        delta: `${resPct}% closed`,
        deltaKind: d.decisions.overdue ? "warn" : "ok",
        meta: [d.decisions.overdue ? `${d.decisions.overdue} action reports overdue` : "On schedule for 90-day closure", "Dual-key council loop"],
        href: ctx.href("councils/actions"),
        kind: d.decisions.overdue ? "warn" : "ok",
        ring: { pct: resPct, kind: d.decisions.overdue ? "warn" : "ok", label: `${resPct}% resolutions closed` },
      },
      {
        value: String(d.work.open),
        label: t("Open institutional tasks"),
        spark: brief?.governance?.closed,
        delta: brief?.governance?.closed ? `${d.work.closed_30} closed (30d)` : null,
        deltaKind: "seal",
        meta: [`${d.work.awaiting} awaiting verification`, `${d.work.closed_30} closed in 30 days`],
        href: ctx.href("team"),
      },
      {
        value: `${d.figures.recorded} / ${d.figures.used}`,
        label: `${t("Shared figures")}, AQAR ${d.aqar.year}`,
        delta: figPct >= 80 ? "Ready" : "Tracking",
        deltaKind: figPct >= 80 ? "heritage" : "seal",
        meta: [`Due ${fmtDate(d.aqar.due_on)}`, `${d.duties?.count || 0} statutory duties ahead`],
        href: ctx.href("quality/aqar"),
        ring: { pct: figPct, kind: figPct >= 80 ? "ok" : "seal", label: `${figPct}% shared figures recorded` },
      },
    ]),
    pulseEl,
    h("div", { class: "home-grid" },
      h("section", { class: "panel home-card stack" },
        h("div", { class: "panel-head" },
          h("div", {}, h("h2", {}, t("Needs a decision")), h("p", {}, "Sorted by urgency, five to a view so nothing hides in an inner scrollbar.")),
          ctx.user.writable_offices.length ? h("a", { class: "btn small", href: ctx.href("quality/directives") }, t("Directives")) : null),
        filterBar,
        queueList,
        pagerBar),
      h("div", { class: "stack-lg" },
        h("section", { class: "panel home-card stack" },
          h("div", { class: "panel-head" },
            h("div", {}, h("h2", {}, t("Schools at a glance")), h("p", {}, "Click a faculty to focus the entire console onto that school.")),
            ctx.scope ? h("a", { class: "btn small", href: `#/` }, "Show all") : null),
          schoolRows.length ? h("div", { class: "school-score-list" }, schoolRows.map((s) => {
            const pct = s.total ? Math.round((100 * s.closed) / s.total) : 0;
            const active = ctx.scope === s.code;
            return h("button", {
              type: "button",
              class: `school-row${active ? " active" : ""}`,
              onclick: () => {
                const base = ctx.path.join("/") || "";
                location.hash = s.code === "CENT" ? `#/${base}` : `#/${base}?scope=${encodeURIComponent(s.code)}`;
                toast(s.code === "CENT" ? "Showing Central offices." : `Focused on ${s.name}.`);
              },
            },
              h("div", { class: "sr-top" },
                h("strong", {}, s.name),
                h("span", { class: "sr-badges" },
                  s.overdue ? h("span", { class: "chip bad" }, `${s.overdue} overdue`) : null,
                  s.awaiting ? h("span", { class: "chip warn" }, `${s.awaiting} verifying`) : null,
                  h("span", { class: "small muted" }, s.total ? `${s.open} open, ${pct}% closed` : "No open tasks"))),
              meter(s.total ? pct : 0, pct >= 75 ? "ok" : pct >= 40 ? "warn" : "bad", { threshold: 75 }));
          })) : empty("No school task activity yet.")),
        h("section", { class: "panel home-card stack" },
          h("div", { class: "panel-head" },
            h("div", {}, h("h2", {}, t("Early warnings")), h("p", {}, "Rules checked continuously against live registers.")),
            h("a", { class: "btn link small", href: ctx.href("data/anomalies") }, t("All rules"), icon("chevron", 14))),
          warnings.length ? h("ul", { class: "warn-list" }, warnings.map((x) => h("li", { class: "warn-row" },
            h("div", {},
              h("div", { class: "row", style: { gap: "8px", marginBottom: "2px" } },
                h("span", { class: `chip ${SEV_KIND[x.severity] || ""}` }, x.severity === "high" ? "High" : x.severity === "medium" ? "Medium" : "Notice"),
                h("strong", {}, x.title)),
              x.detail ? h("p", { class: "small muted" }, x.detail) : null),
            x.route ? h("a", { class: "btn small", href: x.route }, t("Inspect")) : null))) : empty("No early warnings active.")))),
    h("section", { class: "panel home-card stack home-pulse-bento" },
      h("div", { class: "panel-head" },
        h("div", {}, h("h2", {}, t("Accreditation & quality pulse")),
          h("p", {}, `Live projection: ${qData.naac_cgpa != null ? `${qData.naac_cgpa.toFixed(2)} CGPA (${qData.naac_band || "Estimate"})` : "Not scored yet"} · NEP 2020: ${qData.nep_ready ?? 0} of ${qData.nep_total ?? 187} parameters backed (${nepPct}%).`)),
        h("div", { class: "actions" },
          qData.naac_band ? h("span", { class: "chip heritage" }, `Band ${qData.naac_band}`) : null,
          h("a", { class: "btn small", href: ctx.href("brief") }, icon("chart", 15), t("Trends & analytics")),
          h("a", { class: "btn small", href: ctx.href("quality/projection") }, "What-if simulator"),
          h("a", { class: "btn small", href: ctx.href("academics/nep") }, "NEP 2020 return"))),
      h("div", { class: "bento-meter-row" },
        h("span", { class: "small muted" }, `NEP 2020 backing (${nepPct}% vs. 50% milestone)`),
        meter(nepPct, nepPct >= 50 ? "ok" : "warn", { threshold: 50 }))),
    h("section", { class: "panel home-card stack" },
      h("div", { class: "panel-head" },
        h("div", {}, h("h2", {}, t("Upcoming statutory horizon")), h("p", {}, "Next scheduled council sittings and compliance due dates.")),
        h("div", { class: "actions" },
          h("a", { class: "btn small", href: ctx.href("councils/calendar") }, t("Council calendar")),
          h("a", { class: "btn small", href: ctx.href("compliance/calendar") }, t("Statutory calendar")),
          h("a", { class: "btn small", href: ctx.href("brief") }, t("Executive brief")),
          h("a", { class: "btn small", href: ctx.href("records/evidence") }, t("Evidence vault")))),
      horizon.length ? h("div", { class: "horizon-grid" }, horizon.map((it) =>
        h("a", { class: "horizon-card", href: it.href },
          h("div", { class: "row between" }, h("span", { class: "chip" }, it.kind), dueChip(it.date)),
          h("strong", {}, it.title),
          h("span", { class: "small muted" }, it.meta))))
        : empty("No sittings or statutory deadlines in the immediate window.", "Open Governance or Compliance to schedule sittings or duties.")));
}
