// Executive brief & visual analytics (14.4): multi-year university trend charts, faculty readiness,
// NEP 12-area progress, accreditation standing, governance action-taken velocity, and workload.
import { t } from "../i18n.js";
import { api, chartBlock, empty, figures, fmtDate, fmtTime, h, icon, pageHead } from "../ui.js";
import { BELOW, pairedColumns, rankedBars, stackedBars, STATE, SEAL } from "../charts.js";
import { openLineage } from "./lineage.js";
import { openDispatch } from "./dispatch.js";
import { inspectorPane } from "../kit.js";
import { bridgePanel, shieldPanel } from "./shield.js";

const SHORT = { 1: "Curricular aspects", 2: "Teaching and evaluation", 3: "Research and extension", 4: "Infrastructure", 5: "Student support",
  6: "Governance", 7: "Values and practices" };

const BANDS = [[3.76, "A++"], [3.51, "A+"], [3.01, "A"], [2.76, "B++"], [2.51, "B+"], [2.01, "B"], [1.51, "C"], [0, "D"]];

export async function briefView(ctx) {
  const [b, warns, acts, contra, bridge] = await Promise.all([api("/api/brief"), api("/api/warnings"), api("/api/projection/top-actions").catch(() => ({ naac: [], nirf: [] })),
    api("/api/contradictions"), api("/api/data-bridge")]);
  const n = b.naac, g = b.governance, tk = b.tasks.total;
  const str = b.figures.student_teacher_ratio;
  const nextBand = BANDS.slice().reverse().find(([cut]) => cut > n.cgpa);
  const weakest = [...n.criteria].sort((a, c) => a.gp - c.gp)[0];

  const seriesChartPanel = (code, fallbackTitle) => {
    const f = b.figures[code];
    if (!f || !f.series?.length) {
      return h("section", { class: "panel" },
        h("div", { class: "panel-head" }, h("div", {}, h("h3", {}, fallbackTitle), h("p", {}, "No multi-year series recorded yet."))),
        empty("No yearly figures recorded yet", "Load values via Data & checkpoints templates or Shared figures."));
    }
    return h("section", { class: "panel" },
      h("div", { class: "panel-head" },
        h("div", {}, h("h3", {}, f.name), h("p", {}, `Latest (${f.year}): ${f.value} ${f.unit || ""}`)),
        h("button", { class: "btn small", type: "button", onclick: () => openLineage(code) }, "Lineage")),
      chartBlock({
        title: f.name,
        unit: f.unit,
        series: [{ name: f.name, points: f.series }],
        source: f.source || "Recorded institutional figures",
        caption: false,
      }));
  };

  const trendsPanel = () => {
    const nepAreas = b.nep?.areas || [];
    const schReady = b.school_readiness || [];
    return [
      h("div", { class: "cols even" },
        seriesChartPanel("students", "Students enrolled"),
        seriesChartPanel("full_time_teachers", "Full-time teachers")),
      h("div", { class: "cols even" },
        seriesChartPanel("student_teacher_ratio", "Students per full-time teacher"),
        seriesChartPanel("grants_nongovt", "Research grants (non-govt)")),
      h("div", { class: "cols even" },
        seriesChartPanel("expenditure_ex_salary", "Expenditure excluding salary"),
        seriesChartPanel("infra_expenditure", "Infrastructure expenditure")),
      h("div", { class: "cols even" },
        h("section", { class: "panel" },
          h("div", { class: "panel-head" },
            h("div", {}, h("h3", {}, "NEP 2020 coverage across 12 thrust areas"),
              h("p", {}, `${b.nep?.ready ?? 0} of ${b.nep?.total ?? 187} parameters backed by records or answers (${b.nep?.year || ""}).`)),
            h("a", { class: "btn small", href: ctx.href("academics/nep") }, "Open NEP return")),
          nepAreas.length ? rankedBars({
            title: "NEP 2020 coverage by thrust area",
            rows: nepAreas.map((a) => ({
              label: `${a.n}. ${a.short}`,
              title: `${a.short}: ${a.ready} of ${a.total} ready (${a.answered} answered, ${a.fed} record-fed)`,
              value: a.pct,
              color: a.pct < 50 ? BELOW : SEAL,
            })),
            note: "Percentage of parameters either answered or backed by console records.",
          }) : empty("No NEP data loaded")),
        h("section", { class: "panel" },
          h("div", { class: "panel-head" },
            h("div", {}, h("h3", {}, "Faculty NAAC input readiness"),
              h("p", {}, "Average SSR metric input completion by school for the current academic year.")),
            h("a", { class: "btn small", href: ctx.href("quality") }, "Open matrix")),
          schReady.length ? rankedBars({
            title: "School NAAC readiness",
            rows: schReady.map((s) => ({
              label: s.code === "all" ? "University" : `${s.code} · ${s.name}`,
              title: `${s.name}: ${s.pct}% filled`,
              value: s.pct,
              color: s.pct < 50 ? BELOW : SEAL,
            })),
            note: "Calculated from recorded NAAC-HS metric inputs per school.",
          }) : empty("No school inputs recorded yet"))),
    ];
  };

  const naacPanel = () => h("section", { class: "panel" },
    h("div", { class: "panel-head" }, h("div", {}, h("h2", {}, t("Accreditation position by NAAC criterion")),
      h("p", {}, `Planning CGPA ${n.cgpa.toFixed(2)} (${n.band}). Grade point out of 4; amber bars sit below the A band.`)),
      h("a", { class: "btn small", href: ctx.href("quality") }, "Open accreditation")),
    rankedBars({ title: "Grade point by NAAC criterion", max: 4, unit: "", threshold: 3.01, thresholdLabel: "A band starts at 3.01", format: (v) => v.toFixed(2),
      rows: n.criteria.map((c) => ({ label: `${c.n}. ${SHORT[c.n] || c.name}`, title: `Criterion ${c.n}, ${c.name}: ${c.scored} of ${c.metrics} metrics scored, ${c.assumed} on assumed grade points`,
        value: c.gp, color: c.gp < 3.01 ? BELOW : SEAL })),
      note: `${n.coverage.scored} of ${n.coverage.metrics} metrics scored; ${n.coverage.assumed} use an assumed grade point. ${n.method}.` }),
    h("p", { class: "small muted" }, nextBand ? `${weakest ? `Weakest: criterion ${weakest.n}, ${weakest.name} (${weakest.gp.toFixed(2)}). ` : ""}The next band, ${nextBand[1]}, starts at ${nextBand[0]}.` : "Top band reached on this estimate."));

  const scored = b.nirf.parts.filter((p) => p.score !== null);
  const canAssign = ctx.user.role !== "auditor" && (ctx.user.role === "caio" || (ctx.user.post && ctx.user.post.tier < 6));
  const actions = [
    ...(acts.nirf || []).slice(0, 2).map((a) => ({ what: a.action, why: a.now === null || a.now === undefined ? `NIRF ${a.part} (${a.max} marks) cannot be computed until its inputs are recorded` : `NIRF ${a.part}: ${a.now} of ${a.max} marks now`, link: null })),
    ...(acts.naac || []).slice(0, 3).map((a) => ({ what: a.action, why: `Now ${a.now}; adds about ${a.gain.toFixed(3)} to the CGPA. ${a.how}`, link: a.metric })),
  ];
  const nirfPanel = () => h("section", { class: "panel" },
    h("div", { class: "panel-head" }, h("div", {}, h("h2", {}, t("Where the next marks come from")),
      h("p", {}, `NIRF parts computed from the records (${scored.length} of ${b.nirf.parts.length}, worth ${b.nirf.computed_max} marks, ${b.nirf.year}), and the changes that would add most.`)),
      h("a", { class: "btn small", href: ctx.href("quality/projection") }, "Try a what-if")),
    scored.length ? rankedBars({ title: "NIRF parts as a share of their maximum", rows: scored.map((p) => ({ label: `${p.code} (${p.param})`, title: `${p.code}: ${p.score} of ${p.max}. ${p.how || ""}`,
      value: (100 * p.score) / p.max })), note: "Share of each part's maximum marks. The other parts need NIRF's national normalisation." })
      : empty("No part can be computed yet.", "Record full-time teachers and students to compute FSR."),
    actions.length ? h("ul", { class: "worklist cards" }, actions.map((a) => h("li", {},
      h("div", { class: "what" }, h("strong", { class: "clamp" }, a.what), h("span", { class: "sub clamp", title: a.why }, a.why)),
      canAssign ? h("div", { class: "end" }, h("button", { class: "btn small", type: "button", onclick: () => openDispatch({ title: a.what, link_kind: a.link ? "metric" : "", link_ref: a.link, priority: "high" }) }, "Assign")) : null))) : null);

  const atrPct = g.atr_total ? (100 * g.atr_closed) / g.atr_total : null;
  const govPanel = () => h("section", { class: "panel" },
    h("div", { class: "panel-head" }, h("div", {}, h("h2", {}, t("Action taken on council resolutions")),
      h("p", {}, `${g.atr_closed} of ${g.atr_total} closed${g.atr_overdue ? `, ${g.atr_overdue} overdue` : ""}. Opened by sitting month, closed by the month they closed.`)),
      h("a", { class: "btn small", href: ctx.href("councils/actions") }, "Open action taken")),
    pairedColumns({ title: "Action-taken reports opened and closed, last 12 months",
      periods: g.months.map((m) => new Date(`${m}-01T00:00:00`).toLocaleDateString("en-GB", { month: "short" })),
      a: { label: "Opened", color: STATE.open.color, values: g.opened }, b: { label: "Closed", color: STATE.closed.color, values: g.closed } }),
    g.sittings.length ? h("ul", { class: "pulse-list" }, g.sittings.map((m) => h("li", {}, h("a", { href: ctx.href(`councils/sitting/${m.id}`) }, `${m.name}, sitting ${m.number}`),
      h("span", { class: "small muted" }, fmtDate(m.scheduled_for.slice(0, 10)))))) : h("p", { class: "small muted" }, "No sitting is called. Minutes waiting for signatures: " + g.minutes_waiting + "."));

  const units = b.tasks.units.map((u) => ({ ...u, open: u.open - u.overdue, closed: u.closed_30 }));
  const loadPanel = () => h("section", { class: "panel" },
    h("div", { class: "panel-head" }, h("div", {}, h("h2", {}, t("Who is carrying what")),
      h("p", {}, `${tk.open} open (${tk.overdue} overdue), ${tk.awaiting} being verified, ${tk.closed_30} closed in 30 days. Each faculty counts its Dean and everyone under the Dean.`)),
      h("a", { class: "btn small", href: ctx.href("team/organisation") }, "Open the organisation")),
    units.some((u) => u.total) ? stackedBars({ title: "Tasks by unit and state", rows: units, onPick: (u) => { location.hash = ctx.href("team/team", { under: u.code }); } })
      : empty("No task has been assigned yet.", "Assign work with Alt+A; this chart fills as it moves."));

  const warnPanel = () => h("section", { class: "panel flush" },
    h("div", { class: "panel-head" }, h("div", {}, h("h2", {}, t("Early warnings")), h("p", {}, "Computed from the records when this page opened; each names its rule."))),
    warns.length ? h("ul", { class: "worklist" }, warns.slice(0, 6).map((x) => h("li", {},
      h("div", { class: "what" }, h("div", { class: "meta" }, h("span", { class: `chip ${x.severity === "high" ? "bad" : x.severity === "medium" ? "warn" : ""}` }, x.severity === "high" ? "High" : x.severity === "medium" ? "Medium" : "Low"),
        h("span", { class: "kind" }, x.office)), h("strong", { class: "clamp" }, x.title), h("span", { class: "sub clamp", title: x.rule }, x.detail)),
      h("div", { class: "end" }, h("a", { class: "btn small", href: x.route }, "Open")))))
      : empty("No early warning.", "Deadlines, quorum, ratios and returns are checked every time this page opens."));

  const groups = [
    { id: "trends", label: "Multi-year trends & schools", build: trendsPanel },
    { id: "trust", label: "Can we trust the figures", build: () => [h("div", { class: "cols even" }, shieldPanel(ctx, contra, { limit: 4 }), bridgePanel(ctx, bridge, { limit: 4, compact: true }))] },
    { id: "standing", label: "Accreditation and ranking", build: () => [h("div", { class: "cols even" }, naacPanel(), nirfPanel())] },
    { id: "work", label: "Governance and workload", build: () => [h("div", { class: "cols even" }, loadPanel(), govPanel())] },
    { id: "warn", label: warns.length ? `Early warnings (${warns.length})` : "Early warnings", build: () => [warnPanel()] },
  ];
  const printAll = h("div", { class: "print-all", "aria-hidden": "true" });
  const print = () => {
    printAll.replaceChildren(...groups.flatMap((g) => g.build()));
    const done = () => { printAll.replaceChildren(); window.removeEventListener("afterprint", done); };
    window.addEventListener("afterprint", done);
    window.print();
  };
  const bench = inspectorPane({ title: "Executive analytical cockpit", sub: "Multi-year trends, school & NEP readiness, figure trust, accreditation gaps, and governance pace.",
    tabs: groups.map((g) => ({ id: g.id, label: g.label, render: () => h("div", { class: "stack-lg" }, g.build()) })) });
  bench.classList.add("sections");

  return h("div", { class: "page brief fit bench" },
    pageHead("Executive brief", `As of ${fmtTime(b.as_of)}. Visual trends, accreditation standing and governance health computed live from console registers.`,
      h("button", { class: "btn", type: "button", onclick: print }, icon("print", 16), "Print the brief")),
    figures([
      { value: n.cgpa.toFixed(2), unit: n.band, label: "NAAC planning CGPA", kind: n.cgpa < 3.01 ? "warn" : "", meta: [`${n.coverage.scored} of ${n.coverage.metrics} metrics scored`], href: ctx.href("quality/projection") },
      str ? { value: `${str.value.toFixed(2)} : 1`, label: "Students per full-time teacher", kind: str.value > 15 ? "warn" : "", meta: [`${str.year}. NIRF full marks at 15 : 1`], onClick: () => openLineage("student_teacher_ratio") } : null,
      { value: atrPct === null ? "None" : `${atrPct.toFixed(1)}%`, label: "Action-taken reports closed", kind: g.atr_overdue ? "warn" : "", meta: [`${g.atr_overdue} overdue`], href: ctx.href("councils/actions") },
      { value: String(tk.open), label: "Open tasks across the university", kind: tk.overdue ? "bad" : "", meta: [`${tk.overdue} overdue`], href: ctx.href("team/team") },
    ]),
    h("div", { class: "workbench single" }, bench),
    printAll);
}
