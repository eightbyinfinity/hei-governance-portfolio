// Students (14.0, stage 3): every tab is one workbench for the year in the ribbon. Admissions against seats with the
// applications pipeline; the student register under the DPDP Act; the examination loop; results and degree batches;
// credits to the Academic Bank of Credits; placements; alumni. The figure row above names what this tab is about.
import { api, bars, chartBlock, empty, fmtDate, h, metricSrc, num, src, toast } from "../ui.js";
import { inspectorPane, kv, queuePane, strip, workbench } from "../kit.js";
import { hub, metrics, office, regOf, registerSection, tabOf } from "./shared.js";
import { abcTab, notForRole, recordsTab, seesStudents } from "./learners.js";
import { applicationsPanel, placementsPanel } from "./lifecycle.js";
import { examsPage } from "./exams.js";

const TABS = [
  { id: "admissions", label: "Admissions" },
  { id: "records", label: "Student records" },
  { id: "examinations", label: "Examinations" },
  { id: "grades", label: "Course grades" },
  { id: "results", label: "Results and degrees" },
  { id: "abc", label: "Credits and ABC" },
  { id: "placements", label: "Placements" },
  { id: "alumni", label: "Alumni" },
];
const PURPOSE = {
  admissions: "Admissions against sanctioned seats for the year in the ribbon, and the applications behind them.",
  records: "Every student, with the consent the DPDP Act requires; attendance, marks and credits are read only where it allows.",
  examinations: "Each examination from its paper schedule to its declared result, with the NAAC figures it writes.",
  grades: "Every graded course registration for the year and semester in the ribbon: attendance, marks and grade, searched on the server.",
  results: "Results and degree batches; days to result come from the declared examinations.",
  abc: "Credits earned, the batches that carry them to the Academic Bank of Credits, and who is left out and why.",
  placements: "Placement offers for the year in the ribbon, each from its offer letter.",
  alumni: "Graduates, and those who agreed to be contacted.",
};
const median = (xs) => { const a = [...xs].sort((x, y) => x - y); const m = a.length >> 1; return a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2; };
const demoOr = (entries) => (entries.some((e) => e.source_kind === "demonstration") ? src("demonstration", "Includes sample records for the demonstration") : src("entered", "From records entered in the console"));

export async function studentsView(ctx) {
  const tab = tabOf(ctx, TABS, "admissions");
  const L = ctx.lens;
  let body, top = null;
  if (tab === "records") body = await recordsTab(ctx);
  else if (tab === "abc") body = await abcBench(ctx);
  else if (tab === "alumni") body = seesStudents(ctx) ? await alumniBench(ctx) : notForRole();
  else if (tab === "examinations") body = await examsPage(ctx);
  else if (tab === "grades") body = seesStudents(ctx) ? await gradesBench(ctx) : notForRole();
  else if (tab === "admissions") {
    const [m, st] = await Promise.all([metrics(), office(ctx, "STUDENTS")]);
    const adm = regOf(st, "admissions").entries;
    const seats = adm.reduce((n, e) => n + (Number(e.data.seats) || 0), 0), admitted = adm.reduce((n, e) => n + (Number(e.data.admitted) || 0), 0);
    top = strip([
      { label: "Admitted against seats", value: seats ? `${num(admitted)} of ${num(seats)}` : "None", meta: seats ? `${Math.round((100 * admitted) / seats)}% filled, ${L.year || "every year"}` : null },
      { label: "Programmes admitting", value: String(adm.length) },
      { label: "Below 80% of seats", value: String(adm.filter((e) => (Number(e.data.admitted) || 0) < (Number(e.data.seats) || 0) * 0.8).length), tone: "warn" },
      m.students ? { label: "Students enrolled", value: num(m.students.latest.value), meta: `${m.students.latest.period}, published` } : null,
    ]);
    body = registerSection(ctx, st, "admissions", {
      overview: adm.length ? h("div", { class: "wb-section" }, h("h3", {}, "Admitted against sanctioned seats"),
        bars(adm.map((e) => ({ label: e.data.programme || e.title, value: Number(e.data.admitted) || 0, kind: (Number(e.data.admitted) || 0) < (Number(e.data.seats) || 0) * 0.8 ? "warn" : "" })),
          { max: Math.max(...adm.map((e) => Number(e.data.seats) || 0), 1) }),
        h("p", { class: "small muted" }, "Bar length is admitted students against the largest intake. Amber marks a programme below 80% of its seats. ", demoOr(adm))) : null,
      tabs: [
        ...(seesStudents(ctx) ? [{ id: "apps", label: "Applications", render: async () => (await applicationsPanel(ctx)) || empty("Applications are not available.") }] : []),
        ...(m.students ? [{ id: "trend", label: "Enrolment by year", render: () => chartBlock({ title: "Students enrolled", unit: "Whole university, by academic year",
          series: [{ name: "Students", points: m.students.series }], source: metricSrc(m.students), height: 220 }) }] : []),
      ],
    });
  } else if (tab === "results") {
    const [m, ex, list] = await Promise.all([metrics(), office(ctx, "EXAMINATIONS"), api("/api/examinations")]);
    const declared = list.items.filter((e) => e.state === "declared" && (!L.year || e.academic_year === L.year));
    top = strip([
      { label: "Days to result", value: declared.length ? String(Math.round(declared.reduce((n, e) => n + e.result_days, 0) / declared.length)) : "None yet",
        meta: declared.length ? `Average of ${declared.length} declared, ${L.year}` : `No examination declared in ${L.year}`, href: ctx.href("students/examinations") },
      { label: "Pass percentage", value: declared.length ? `${Math.round(declared.reduce((n, e) => n + (e.pass_pct || 0), 0) / declared.length)}%` : "None yet" },
      m.graduates ? { label: "Students graduating", value: num(m.graduates.latest.value), meta: `${m.graduates.latest.period}, published` } : null,
    ]);
    body = registerSection(ctx, ex, "degree_seals", {
      tabs: m.graduates ? [{ id: "g", label: "Graduates by year", render: () => chartBlock({ title: "Students graduating", unit: "Whole university, by academic year",
        series: [{ name: "Graduates", points: m.graduates.series }], source: metricSrc(m.graduates), height: 220 }) }] : [],
    });
  } else {
    const st = await office(ctx, "STUDENTS");
    const offers = regOf(st, "placements").entries.filter((e) => e.status !== "declined" && Number(e.data.ctc_lakh) > 0);
    top = strip([
      { label: "Offers", value: String(offers.length), meta: L.year },
      { label: offers.length >= 10 ? "Median offer" : "Median offer", value: offers.length >= 10 ? `₹${num(median(offers.map((e) => Number(e.data.ctc_lakh))))} lakh` : "From 10 offers",
        meta: offers.length >= 10 ? demoOr(offers) : `${offers.length} recorded so far` },
    ]);
    body = registerSection(ctx, st, "placements", { sortKey: "offer_date",
      overview: seesStudents(ctx) ? await placementsPanel(ctx, L.year) : null });
  }
  return hub(ctx, { area: "students", title: "Students", current: tab, tabs: TABS, purpose: PURPOSE[tab], figuresEl: top, body });
}

// ------------------------------------------------ Credits and ABC: terms waiting and batches, one queue
async function abcBench(ctx) {
  if (!seesStudents(ctx)) return notForRole();
  const a = await api("/api/abc");
  const exam = ctx.user.writable_offices.includes("EXAMINATIONS");
  const items = [...a.pending.map((p) => ({ kind: "pending", key: `p:${p.term}`, ...p })), ...a.batches.map((b) => ({ kind: "batch", key: `b:${b.id}`, ...b }))];
  const queue = queuePane({
    title: "Credits to the Academic Bank", items, key: (x) => x.key, searchLabel: "Search term or batch",
    text: (x) => `${x.term} ${x.kind === "batch" ? `batch ${x.id} ${x.state} ${x.portal_ref || ""}` : "waiting"}`,
    filters: [{ id: "k", label: "Kinds", options: [["pending", "Waiting to be sent"], ["prepared", "Prepared"], ["uploaded", "Uploaded"]],
      test: (x, v) => (v === "pending" ? x.kind === "pending" : x.kind === "batch" && x.state === v) }],
    row: (x) => x.kind === "pending"
      ? { meta: [h("span", { class: "chip warn" }, "Waiting")], title: x.term, aside: `${x.credits} credits`, sub: `${x.n} course results not yet in a batch`, tone: "warn" }
      : { meta: [h("span", { class: `chip ${x.state === "uploaded" ? "ok" : "seal"}` }, x.state === "uploaded" ? "Uploaded" : "Prepared")], title: `Batch ${x.id}, ${x.term}`,
          aside: `${x.credits} credits`, sub: `${x.rows} results${x.excluded.length ? `, ${x.excluded.length} students left out` : ""}${x.portal_ref ? `, ${x.portal_ref}` : ""}` },
    onPick: (x) => bench.show(x ? pane(x) : overview()),
  });
  function pane(x) {
    if (x.kind === "pending") return inspectorPane({ title: `Credits waiting, ${x.term}`, sub: `${x.n} course results, ${x.credits} credits.`, back: () => queue.clear(),
      actions: exam ? [h("button", { class: "btn primary small", type: "button", onclick: async () => {
        try { const b = await api("/api/abc/batches", { method: "POST", body: { term: x.term } });
          toast(`Batch ${b.id} prepared with ${b.rows} results${b.excluded.length ? `; ${b.excluded.length} students left out` : ""}.`); ctx.reload(); }
        catch (err) { toast(err.message, "bad"); } } }, "Prepare a batch")] : [],
      tabs: [{ id: "w", label: "What happens", render: () => h("p", {}, "A batch leaves out students without an APAAR ID or without the consent the law requires, and says why. Download it, upload it on the ABC portal, then a second officer records the portal's reference.") }] });
    return inspectorPane({ title: `Batch ${x.id}`, sub: `${x.term}. Prepared by ${x.prepared_by} on ${fmtDate(x.prepared_at)}.`, back: () => queue.clear(),
      chips: [h("span", { class: `chip ${x.state === "uploaded" ? "ok" : "seal"}` }, x.state === "uploaded" ? "Uploaded" : "Prepared")],
      actions: x.state === "prepared" && exam ? [h("a", { class: "btn small", href: `/api/abc-batch/${x.id}.csv`, download: `abc-batch-${x.id}.csv` }, "Download"),
        h("button", { class: "btn primary small", type: "button", onclick: () => recordUpload(ctx, x) }, "Record the upload")] : [],
      tabs: [
        { id: "d", label: "Batch", render: () => kv([["Results", String(x.rows)], ["Credits", String(x.credits)], ["Fingerprint", h("span", { class: "mono" }, `${x.sha256.slice(0, 16)}…`)],
          ["Uploaded", x.uploaded_at ? `${fmtDate(x.uploaded_at)} by ${x.uploaded_by}, portal reference ${x.portal_ref}` : null]]) },
        { id: "x", label: `Left out (${x.excluded.length})`, render: () => x.excluded.length ? h("ul", { class: "plain-list" }, x.excluded.map((e) => h("li", {}, h("strong", {}, e.student), `: ${e.reason}`)))
          : h("p", { class: "muted" }, "Nobody was left out.") },
      ] });
  }
  function overview() {
    const earned = a.programmes.reduce((n, p) => n + p.earned, 0), inAbc = a.programmes.reduce((n, p) => n + p.in_abc, 0);
    return inspectorPane({ title: "Credits by programme", sub: "Every credit a student earns rolls up to the programme and, once uploaded against the student's APAAR ID, to the Academic Bank of Credits.",
      tabs: [{ id: "o", label: "Overview", render: () => h("div", { class: "stack-lg" },
        strip([{ label: "Credits earned", value: num(earned) }, { label: "In ABC", value: num(inAbc), meta: earned ? `${Math.round((100 * inAbc) / earned)}% of earned` : null },
          { label: "Terms waiting", value: String(a.pending.length), tone: a.pending.length ? "warn" : "" }]),
        a.programmes.length ? h("div", { class: "wb-section" }, h("h3", {}, "Share of earned credits in ABC, by programme"),
          bars(a.programmes.map((p) => ({ label: `${p.code || p.title} (${p.students})`, value: p.earned ? Math.round((100 * p.in_abc) / p.earned) : 0 })), { max: 100, format: (x) => `${x}%` }))
          : empty("No student records yet.", "Credits appear here once students are added and graded.")) }] });
  }
  const bench = workbench(queue, overview());
  return bench.el;
}

function recordUpload(ctx, b) {
  import("./learners.js").then((m) => (m.uploadedDrawer ? m.uploadedDrawer(ctx, b) : toast("Open the batch from the Credits and ABC tab.", "warn")));
}

// ------------------------------------------------ Alumni
async function alumniBench(ctx) {
  const first = await api("/api/alumni?page=1");
  let alumni = first.alumni;
  for (let p = 2; p <= Math.min(first.pages, 10); p += 1) alumni = alumni.concat((await api(`/api/alumni?page=${p}`)).alumni);
  const queue = queuePane({
    title: "Alumni", items: alumni, key: (r) => r.enrolment_no, searchLabel: "Search graduate, programme or employer",
    text: (r) => `${r.enrolment_no} ${r.name} ${r.programme} ${r.employer || ""}`,
    filters: [{ id: "c", label: "Contact", options: [["yes", "Can be contacted"], ["no", "No consent to contact"]], test: (r, v) => (v === "yes") === !!r.reachable }],
    row: (r) => ({ meta: [r.reachable ? h("span", { class: "chip ok" }, "Can be contacted") : h("span", { class: "chip" }, "No consent")], title: r.enrolment_no,
      aside: r.exit_on ? fmtDate(r.exit_on) : null, sub: `${r.programme_code || r.programme}${r.employer ? `, ${r.employer}` : ""}` }),
    onPick: (r) => bench.show(r ? inspectorPane({ title: r.enrolment_no, sub: r.name, back: () => queue.clear(),
      tabs: [{ id: "d", label: "Graduate", render: () => kv([["Programme", r.programme], ["Admitted", String(r.admission_year)], ["Left", r.exit_on ? fmtDate(r.exit_on) : null],
        ["Degree", r.certificate_no || "Awarded before the console"], ["Placed with", r.employer], ["Contact", r.reachable ? (r.email || "Yes") : "No consent to contact"]]) }] }) : overview()),
  });
  const overview = () => inspectorPane({ title: `Alumni: ${first.total}`, sub: first.note,
    tabs: [{ id: "o", label: "Overview", render: () => strip([{ label: "Graduates", value: String(first.total) }, { label: "Can be contacted", value: String(first.reachable) }]) }] });
  const bench = workbench(queue, overview());
  return bench.el;
}

// Course grades (14.0, stage 4): graded registrations paged on the server, for the year and semester in the ribbon.
// The facets of the first page give the grade filter; a shortfall below 75% is one click away.
async function gradesBench(ctx) {
  const L = ctx.lens;
  const base = { year: L.year || "", ...(L.semester && L.semester !== "year" ? { semester: L.semester } : {}), ...(ctx.scope ? { scope: ctx.scope } : {}) };
  const first = await api(`/api/results?${new URLSearchParams({ ...base, page: 1, page_size: 15 })}`);
  const grades = Object.keys(first.facets.grade || {}).filter(Boolean).sort();
  const pane = (r) => inspectorPane({ title: `${r.enrolment_no}, ${r.course}`, sub: `${r.course_title}. ${r.term}.`, back: () => queue.clear(),
    chips: [h("span", { class: `chip ${r.attendance_pct < 75 ? "warn" : ""}` }, `Attendance ${r.attendance_pct}%`), h("span", { class: "chip" }, `Grade ${r.grade}`)],
    tabs: [{ id: "m", label: "Marks", render: () => kv([["Classes", `${r.classes_attended} of ${r.classes_held} attended`], ["Internal", r.internal == null ? null : `${r.internal} of 40`],
      ["End-semester", r.end_sem == null ? null : `${r.end_sem} of 60`], ["Grade point", r.grade_point == null ? null : String(r.grade_point)], ["Credits earned", String(r.credits_earned)],
      ["School", ctx.facultyName(r.faculty)]]) }] });
  const overview = () => inspectorPane({ title: `Grades, ${L.year || "every year"}`, sub: `${num(first.total)} graded registrations in the ribbon's year and semester.`,
    tabs: [{ id: "g", label: "By grade", render: () => first.total ? bars(grades.map((g) => ({ label: `Grade ${g}`, value: first.facets.grade[g] })), { max: Math.max(...Object.values(first.facets.grade)) })
      : empty(`No graded registration in ${L.year}.`, "Grades appear once marks are confirmed and verified in an examination.") }] });
  let bench;
  const queue = queuePane({
    title: "Graded registrations", searchLabel: "Search enrolment number or course", key: (r) => r.id,
    filters: [{ id: "grade", label: "Grades", all: "Any grade", options: grades.map((g) => [g, `Grade ${g}`]) },
      { id: "short", label: "Attendance", all: "Attendance", options: [["1", "Below 75%"]] }],
    sort: [{ id: "enrolment", label: "Enrolment number" }, { id: "course", label: "Course" }, { id: "-grade", label: "Highest grade point" }, { id: "attendance", label: "Lowest attendance" }],
    fetch: async ({ q, filters, page, size, sort }) => {
      const r = await api(`/api/results?${new URLSearchParams({ ...base, page: page + 1, page_size: size, q, sort: sort || "enrolment", grade: filters.grade || "", short: filters.short || "" })}`);
      return { items: r.items, total: r.total };
    },
    row: (r) => ({ meta: [h("span", { class: "chip" }, `Grade ${r.grade}`), r.attendance_pct < 75 ? h("span", { class: "chip warn" }, "Below 75%") : null].filter(Boolean),
      title: `${r.enrolment_no}, ${r.course}`, aside: `${r.attendance_pct}%`, sub: `${r.course_title}, ${r.term}`, tone: r.attendance_pct < 75 ? "warn" : "" }),
    empty: h("div", { class: "wb-none" }, h("p", {}, `No graded registration in ${L.year}.`)),
    onPick: (r) => bench.show(r ? pane(r) : overview()),
  });
  bench = workbench(queue, overview());
  return bench.el;
}
