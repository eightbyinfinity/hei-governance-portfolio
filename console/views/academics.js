// Academics: programmes, NEP 2020 credit structures, Indian Knowledge Systems share, faculty posts,
// and one page per constituent faculty.
import { api, chartBlock, crumbs, dataTable, empty, figures, h, icon, meter, metricSrc, pageHead, s, statusChip, titleCell, toast } from "../ui.js";
import { hub, metricFigure, metrics, office, registerSection, tabOf } from "./shared.js";
import { coursesTab, facultyProfiles, nepTab, outcomesTab, timetableTab } from "./backbone.js";

const TABS = [
  { id: "programmes", label: "Programmes" },
  { id: "courses", label: "Courses" },
  { id: "credits", label: "Credits (NEP 2020)" },
  { id: "iks", label: "Indian Knowledge Systems" },
  { id: "outcomes", label: "Outcomes" },
  { id: "timetable", label: "Timetable" },
  { id: "faculty", label: "Faculty" },
  { id: "nep", label: "NEP return" },
  { id: "faculties", label: "Faculties" },
];
const TEMPLATES = {
  honours: { major: 80, minor: 32, multidisciplinary: 9, aec: 8, sec: 9, vac: 8, internship: 2, research: 12, iks: 8 },
  degree: { major: 60, minor: 24, multidisciplinary: 9, aec: 8, sec: 9, vac: 6, internship: 4, research: 0, iks: 6 },
};
const CREDIT_SOURCE = "https://www.cuj.ac.in/file/noticeNCRFfinal.pdf";

export async function academicsView(ctx) {
  if (ctx.path[1] === "faculties" && ctx.path[2]) return facultyPage(ctx, ctx.path[2].toUpperCase());
  const tab = tabOf(ctx, TABS, "programmes");
  const [m, cur] = await Promise.all([metrics(), api("/api/curriculum")]);
  const progs = cur.programmes.filter((p) => !ctx.scope || p.faculty === ctx.scope);
  const structured = progs.filter((p) => p.structure_status || p.computed);
  const vacancies = m.sanctioned_posts && m.full_time_teachers ? m.sanctioned_posts.latest.value - m.full_time_teachers.latest.value : null;

  let body;
  if (tab === "programmes") {
    const acad = await office(ctx, "ACADEMIC");
    body = registerSection(ctx, acad, "programmes", { title: "Programme register",
      overview: h("p", { class: "notice", role: "note" }, `The published report counts ${m.programmes_offered?.latest.value ?? "the"} programmes for ${m.programmes_offered?.latest.period ?? "the latest year"}. `,
        "This register holds the programmes entered so far; the sample entries are marked Demo.") });
  } else if (tab === "credits") body = creditsTab(ctx, cur, progs);
  else if (tab === "courses") body = await coursesTab(ctx);
  else if (tab === "outcomes") body = await outcomesTab(ctx);
  else if (tab === "timetable") body = await timetableTab(ctx);
  else if (tab === "nep") body = await nepTab(ctx);
  else if (tab === "iks") body = iksTab(ctx, cur, progs);
  else if (tab === "faculty") {
    const fac = await office(ctx, "FACULTY");
    body = h("div", { class: "stack-lg" },
      m.full_time_teachers ? h("section", { class: "panel" }, chartBlock({ title: "Full-time teachers and sanctioned posts", unit: "Teachers, by academic year",
        series: [{ name: "Teachers", points: m.full_time_teachers.series }, { name: "Posts", points: m.sanctioned_posts.series }],
        source: metricSrc(m.full_time_teachers) })) : null,
      await facultyProfiles(ctx),
      registerSection(ctx, fac, "recruitment", { title: "Recruitment requisitions" }));
  } else body = facultiesTab(ctx, cur);

  return hub(ctx, {
    area: "academics", title: "Academics", current: tab, tabs: TABS,
    purpose: "Programmes, courses and their credit structures under NEP 2020, outcomes, the timetable, faculty, the state NEP return and the six faculties.",
    figuresEl: figures([
      metricFigure(ctx, m.programmes_offered, "Programmes offered"),
      { value: `${structured.length} of ${progs.length}`, label: "Programmes with a credit structure", meta: [`${progs.filter((p) => p.computed).length} computed from courses`] },
      metricFigure(ctx, m.full_time_teachers, "Full-time teachers"),
      vacancies === null ? null : { value: String(vacancies), label: "Vacant sanctioned posts", dim: !!ctx.scope,
        meta: [...(ctx.scope ? ["Institution-level only"] : []), m.sanctioned_posts.latest.period, UI_computed("Sanctioned posts minus full-time teachers")] },
    ]),
    body,
  });
}

function UI_computed(text) { return h("span", { class: "src", tabindex: "0", title: `Computed by the console: ${text}` }, "Computed"); }

// ------------------------------------------------ credits
function creditsTab(ctx, cur, progs) {
  if (!progs.length) return h("section", { class: "panel" }, empty("No programme is in the register for this scope.", "Add programmes in the Programmes tab first."));
  const selected = progs.find((p) => p.id === Number(ctx.query.open)) || progs[0];
  return h("div", { class: "cols prog-split" },
    h("section", { class: "panel flush", "aria-label": "Programmes" },
      h("div", { class: "panel-head" }, h("h2", {}, "Programmes")),
      h("ul", { style: { listStyle: "none" } }, progs.map((p) => h("li", {},
        h("a", { class: "cal-item", style: { gridTemplateColumns: "minmax(0, 1fr) auto", background: p.id === selected.id ? "var(--seal-tint)" : null },
          href: ctx.href("academics/credits", { open: p.id }), "aria-current": p.id === selected.id ? "true" : null },
          h("span", { style: { minWidth: 0 } }, h("span", { class: "clamp" }, p.title), h("span", { class: "sub" }, [p.data.code, p.data.level].filter(Boolean).join(", "))),
          p.computed ? h("span", { class: "chip ok" }, "From courses") : p.structure_status ? statusChip(p.structure_status === "approved" ? "approved" : "draft") : h("span", { class: "chip" }, "None")))))),
    programmeDetail(ctx, selected, cur));
}

const SHORT_EXIT = { certificate: "Certificate", diploma: "Diploma", degree: "Degree", honours: "Honours" };
function exitLadder(fw, total) {
  const W = 640, H = 104, L = 24, R = 28, max = 176;
  const X = (c) => L + (Math.min(c, max) / max) * (W - L - R);
  const svg = s("svg", { viewBox: `0 0 ${W} ${H}`, class: "chart", role: "img", "aria-label": `Exit milestones; this structure totals ${total} credits` });
  svg.append(s("line", { x1: L, x2: W - R, y1: 38, y2: 38, stroke: "currentColor", "stroke-opacity": 0.15, "stroke-width": 6, "stroke-linecap": "round" }));
  if (total > 0) svg.append(s("line", { x1: L, x2: X(total), y1: 38, y2: 38, stroke: "var(--seal)", "stroke-width": 6, "stroke-linecap": "round" }));
  fw.exits.forEach((e) => {
    const x = X(e.credits), reached = total >= e.credits;
    svg.append(s("g", {},
      s("path", { d: `M${x} 29l9 9-9 9-9-9z`, fill: reached ? "var(--seal)" : "var(--surface)", stroke: reached ? "var(--seal)" : "currentColor", "stroke-width": 1.5 }),
      s("text", { x, y: 68, "text-anchor": "middle", "font-size": 13, "font-weight": 600, fill: "currentColor" }, `${e.credits}`),
      s("text", { x, y: 86, "text-anchor": "middle", "font-size": 13, fill: "currentColor", "fill-opacity": 0.75 }, `${SHORT_EXIT[e.code]}, year ${e.years}`)));
  });
  svg.append(s("text", { x: Math.max(L + 10, Math.min(X(total), W - R)), y: 16, "text-anchor": "middle", "font-size": 13, "font-weight": 600, fill: "var(--seal)" }, `${total}`));
  return svg;
}

function programmeDetail(ctx, p, cur) {
  const fw = cur.framework;
  const alloc = { ...Object.fromEntries(fw.categories.map((c) => [c.code, 0])), iks: 0, ...(p.structure_status || p.computed ? p.allocations : {}) };
  const inputs = {}, marks = {};
  const ladder = h("div", {});
  const summary = h("div", { role: "status", "aria-live": "polite" });
  const grid = h("div", { class: "credit-grid" },
    h("span", { class: "head" }, "Course category"), h("span", { class: "head" }, "Credits"), h("span", { class: "head" }, "Minimum (3-year / 4-year)"));
  const canEdit = cur.can_write && !p.computed;
  fw.categories.forEach((c) => {
    inputs[c.code] = h("input", { id: `cr-${c.code}`, type: "number", min: 0, max: 200, value: String(alloc[c.code] || 0), disabled: !canEdit, oninput: recompute });
    marks[c.code] = h("span", {});
    grid.append(h("label", { for: `cr-${c.code}` }, c.label), inputs[c.code], h("span", { class: "small" }, `${c.min3} / ${c.min4} `, marks[c.code]));
  });
  inputs.iks = h("input", { id: "cr-iks", type: "number", min: 0, max: 200, value: String(alloc.iks || 0), disabled: !canEdit, oninput: recompute });
  marks.iks = h("span", {});
  grid.append(h("label", { for: "cr-iks" }, "Of which Indian Knowledge Systems"), inputs.iks, h("span", { class: "small" }, "At least 5% of total ", marks.iks));

  function recompute() {
    const a = Object.fromEntries(fw.categories.map((c) => [c.code, Math.max(0, Number(inputs[c.code].value) || 0)]));
    const total = Object.values(a).reduce((x, y) => x + y, 0);
    const iks = Math.max(0, Number(inputs.iks.value) || 0);
    const target = total >= 160 ? "min4" : "min3";
    let short = 0;
    fw.categories.forEach((c) => {
      const ok = a[c.code] >= c[target];
      if (!ok) short++;
      marks[c.code].className = ok ? "met" : "short";
      marks[c.code].textContent = ok ? "met" : `short by ${c[target] - a[c.code]}`;
    });
    const iksNeed = Math.ceil((total * 5) / 100);
    marks.iks.className = iks >= iksNeed && total ? "met" : "short";
    marks.iks.textContent = !total ? "" : iks >= iksNeed ? `met (${((100 * iks) / total).toFixed(1)}%)` : `short by ${iksNeed - iks}`;
    const reached = [...fw.exits].reverse().find((e) => total >= e.credits);
    ladder.replaceChildren(exitLadder(fw, total));
    summary.replaceChildren(h("p", {}, h("strong", {}, `${total} credits. `),
      reached ? `Reaches the ${reached.label.toLowerCase()} exit after year ${reached.years}. ` : "Below the first exit at 40 credits. ",
      total < 120 ? "A degree needs at least 120." : short ? `${short} ${short === 1 ? "category is" : "categories are"} below the ${target === "min4" ? "4-year" : "3-year"} minimum.` : `Every category meets the ${target === "min4" ? "4-year honours" : "3-year degree"} minimum.`));
    return { ...a, ...(iks ? { iks } : {}) };
  }
  const fill = (kind) => () => { Object.entries(TEMPLATES[kind]).forEach(([k, v]) => { inputs[k].value = String(v); }); recompute(); };
  const save = h("button", { class: "btn primary", type: "button", onclick: async () => {
    try {
      const r = await api(`/api/curriculum/${p.id}`, { method: "PUT", body: { allocations: recompute() } });
      toast(r.compliant ? "Saved as a draft. A different officer can now approve it." : "Saved as a draft. It does not meet the minimums yet.");
      ctx.reload();
    } catch (err) { toast(err.message, "bad"); }
  } }, "Save structure");
  const approve = h("button", { class: "btn", type: "button", onclick: async () => {
    try { await api(`/api/curriculum/${p.id}/approve`, { method: "POST" }); toast("Credit structure approved."); ctx.reload(); }
    catch (err) { toast(err.message, "bad"); }
  } }, icon("seal", 18), "Approve structure");
  setTimeout(recompute, 0);
  return h("section", { class: "panel stack-lg", "aria-labelledby": "prog-title" },
    h("div", { class: "panel-head" },
      h("div", {}, h("h2", { id: "prog-title" }, p.title), h("p", {}, [p.data.code, p.data.level, p.faculty ? ctx.facultyName(p.faculty) : null].filter(Boolean).join(", "))),
      p.computed ? h("span", { class: "chip ok" }, "From courses") : p.structure_status ? statusChip(p.structure_status === "approved" ? "approved" : "draft") : h("span", { class: "chip" }, "No structure yet")),
    p.computed ? h("p", { class: "notice ok" }, `Computed from ${p.course_count} courses, not typed. To change it, change the courses. `,
      h("a", { href: ctx.href("academics/courses", { programme: p.id }) }, "Open the courses")) : null,
    h("div", { class: "stack" }, h("h3", {}, "Multiple entry and exit"), ladder, summary),
    p.ladder ? h("div", { class: "table-wrap" }, h("table", {},
      h("thead", {}, h("tr", {}, h("th", {}, "Semester"), h("th", { class: "num" }, "Credits"), h("th", { class: "num" }, "Cumulative"), h("th", {}, "Exit available"))),
      h("tbody", {}, p.ladder.map((l) => h("tr", {}, h("td", {}, String(l.semester)), h("td", { class: "num" }, String(l.credits)), h("td", { class: "num" }, String(l.cumulative)),
        h("td", {}, l.exit || h("span", { class: "muted" }, "None yet"))))))) : null,
    h("div", { class: "stack" }, h("h3", {}, "Credits by course category"), grid),
    p.computed ? null : canEdit ? h("div", { class: "actions" }, save,
      h("button", { class: "btn small", type: "button", onclick: fill("honours") }, "Fill 4-year honours minimums"),
      h("button", { class: "btn small", type: "button", onclick: fill("degree") }, "Fill 3-year degree minimums"),
      p.structure_status === "draft" && cur.can_approve && p.structure_by !== ctx.user.login ? approve : null)
      : h("p", { class: "small muted" }, "Your role can read credit structures but not change them."),
    p.structure_status === "draft" && p.structure_by === ctx.user.login ? h("p", { class: "small muted" }, "You entered this structure, so a different officer must approve it.") : null,
    h("p", { class: "small muted" }, `Checked against the ${cur.framework.reference}. `,
      h("a", { href: CREDIT_SOURCE, target: "_blank", rel: "noopener noreferrer" }, "Category minimums, Table 1"),
      `. IKS: ${cur.framework.iks.reference}.`));
}

// ------------------------------------------------ IKS
function iksTab(ctx, cur, progs) {
  const rows = progs.map((p) => ({ ...p, ev: p.evaluation }));
  const withStructure = rows.filter((r) => r.ev);
  const meeting = withStructure.filter((r) => r.ev.iks_ok).length;
  return h("div", { class: "stack-lg" },
    h("p", { class: "notice", role: "note" }, `UGC guidance asks that at least 5% of a programme's credits come from Indian Knowledge Systems courses. `,
      `${meeting} of ${withStructure.length} programmes with a recorded structure meet it. IKS credits come from courses marked as IKS, or are entered on a typed structure.`),
    h("section", { class: "panel flush" },
      rows.length ? dataTable({ caption: "IKS share by programme", rows, onOpen: (r) => { location.hash = ctx.href("academics/credits", { open: r.id }); }, columns: [
        { key: "title", label: "Programme", title: true, sort: (r) => r.title, render: (r) => titleCell(r.title, r.faculty ? ctx.facultyName(r.faculty) : null) },
        { key: "total", label: "Total credits", num: true, render: (r) => r.ev ? String(r.ev.total) : "" },
        { key: "iks", label: "IKS credits", num: true, render: (r) => r.ev ? String(r.ev.iks) : "" },
        { key: "share", label: "Share", num: true, sort: (r) => r.ev?.iks_share ?? -1, render: (r) => r.ev ? `${r.ev.iks_share}%` : "" },
        { key: "bar", label: "Against 5%", render: (r) => r.ev ? h("div", { style: { width: "120px" } }, meter(Math.min(100, (r.ev.iks_share / 5) * 100), r.ev.iks_ok ? "" : "warn")) : null },
        { key: "state", label: "Status", render: (r) => !r.ev ? h("span", { class: "chip" }, "No structure") : r.ev.iks_ok ? statusChip("met") : h("span", { class: "chip warn" }, `Short by ${r.ev.iks_needed}`) },
      ] }) : empty("No programme in this scope.")));
}

// ------------------------------------------------ faculties
function facultiesTab(ctx, cur) {
  const rows = ctx.faculties.map((f) => {
    const progs = cur.programmes.filter((p) => p.faculty === f.code);
    return { ...f, programmes: progs.length, structured: progs.filter((p) => p.structure_status || p.computed).length };
  });
  return h("section", { class: "panel flush" },
    h("div", { class: "panel-head" }, h("div", {}, h("h2", {}, "Constituent faculties"),
      h("p", {}, "Published figures are for the whole university. Each faculty page gathers the records entered for that faculty."))),
    dataTable({ caption: "Constituent faculties", rows, onOpen: (f) => { location.hash = `#/academics/faculties/${f.code}`; }, columns: [
      { key: "name", label: "Faculty", title: true, render: (f) => titleCell(f.name, f.code) },
      { key: "programmes", label: "Programmes in register", num: true },
      { key: "structured", label: "With credit structure", num: true },
      { key: "go", label: "", render: (f) => h("a", { href: `#/academics/faculties/${f.code}`, onclick: (e) => e.stopPropagation() }, "Open faculty page") },
    ] }));
}

async function facultyPage(ctx, code) {
  const f = ctx.faculties.find((x) => x.code === code);
  if (!f) return h("div", { class: "page" }, pageHead("Faculty not found", "Check the link."), h("a", { class: "btn", href: "#/academics/faculties" }, "All faculties"));
  const scoped = { ...ctx, scope: code };
  const OFFICES = ["ACADEMIC", "STUDENTS", "EXAMINATIONS", "FACULTY", "RESEARCH", "OUTREACH"];
  const data = await Promise.all(OFFICES.map((o) => office(scoped, o)));
  const records = data.flatMap((d) => d.registers.flatMap((r) => r.entries.map((e) => ({ ...e, register_code: r.code, register: r.title, office: d.office.code }))));
  const by = (o, r) => data.find((d) => d.office.code === o).registers.find((x) => x.code === r)?.entries || [];
  const admissions = by("STUDENTS", "admissions");
  const seats = admissions.reduce((n, e) => n + (Number(e.data.seats) || 0), 0), admitted = admissions.reduce((n, e) => n + (Number(e.data.admitted) || 0), 0);
  const posts = by("FACULTY", "recruitment").filter((e) => e.status !== "filled").reduce((n, e) => n + (Number(e.data.posts) || 0), 0);
  const today = new Date().toISOString().slice(0, 10);
  const events = by("OUTREACH", "events").filter((e) => (e.data.event_date || "") >= today).length;
  const ROUTE = { programmes: "academics/programmes", admissions: "students/admissions", placements: "students/placements", exams: "students/examinations",
    recruitment: "academics/faculty", events: "outreach/events", enquiries: "outreach/enquiries", grants: "research/grants", publications: "research/publications" };
  return h("div", { class: "page" },
    crumbs([["Academics", "#/academics"], ["Faculties", "#/academics/faculties"], [f.name]]),
    pageHead(f.name, "Everything recorded for this faculty. Published figures for the university are not broken down by faculty, so none are shown here.",
      h("a", { class: "btn", href: `#/academics/programmes?scope=${code}` }, "View the console for this faculty")),
    figures([
      { value: String(by("ACADEMIC", "programmes").length), label: "Programmes in the register", meta: ["Entered here"] },
      { value: seats ? `${admitted} of ${seats}` : "None", label: "Admitted against seats", meta: ["Admissions register"] },
      { value: String(posts), label: "Teaching posts being filled", meta: ["Recruitment register"] },
      { value: String(events), label: "Events coming up", meta: ["Events register"] },
    ]),
    h("section", { class: "panel flush" },
      h("div", { class: "panel-head" }, h("div", {}, h("h2", {}, "Records for this faculty"), h("p", {}, "From every register. Select a record to open it where it is kept."))),
      records.length ? dataTable({ caption: `Records for ${f.name}`, rows: records, onOpen: (e) => { location.hash = `#/${ROUTE[e.register_code] || "academics"}?scope=${code}&open=${e.id}`; },
        columns: [
          { key: "title", label: "Record", title: true, sort: (e) => e.title, render: (e) => titleCell(e.title, null, e.source_kind === "demonstration" ? h("span", { class: "src demo" }, "Demo") : null) },
          { key: "register", label: "Register", sort: (e) => e.register },
          { key: "status", label: "Status", render: (e) => statusChip(e.status) },
        ] }) : h("div", {}, h("p", { class: "empty" }, "No record has been entered for this faculty yet."))));
}
