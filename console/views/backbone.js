// Phase 4: the academic backbone in the interface. Courses (whose credits make the programme's structure),
// outcomes and their attainment, the timetable that refuses clashes, faculty profiles with workload and
// appraisal, and the NEP 2020 return (PRAMAAN) with the records behind every answer.
import { linksBlock } from "./naacdata.js";
import { inspectorPane, queuePane, strip, workbench } from "../kit.js";
import { api, dataTable, drawer, empty, field, fileInput, fmtDate, form, h, meter, num, select, src, titleCell, toast, uploadEvidence, verdict } from "../ui.js";

const CAT_SHORT = { major: "Major", minor: "Minor", multidisciplinary: "Multidisciplinary", aec: "AEC", sec: "SEC", vac: "VAC", internship: "Internship", research: "Research" };
const srcTag = (kind) => (kind === "demonstration" || kind === "DEMO-V6" ? src("demonstration", "Demonstration record") : kind === "ENTERED" ? src("entered", "Entered by an officer") : null);

async function backbone(ctx, programme) {
  return api(`/api/backbone${programme ? `?programme=${programme}` : ""}`);
}

function programmeSelect(ctx, b, current, route) {
  const progs = b.programmes.filter((p) => !ctx.scope || p.faculty === ctx.scope);
  const sel = select("programme", [["", "All programmes"], ...progs.map((p) => [String(p.id), `${p.title}${p.courses ? ` (${p.courses} courses)` : ""}`])], current || "",
    { "aria-label": "Programme", onchange: () => { location.hash = ctx.href(route, { programme: sel.value }); } });
  return sel;
}

// ------------------------------------------------ courses
// The course catalogue (14.0, stage 4): searched, filtered and paged on the server, so a university of 600 courses or
// more opens as fast as one of sixty. Selecting a course opens it with its outcomes and teacher.
export async function coursesTab(ctx) {
  const prog = ctx.query.programme ? Number(ctx.query.programme) : null;
  const b = await backbone(ctx, prog);
  const courses = b.courses.filter((c) => !ctx.scope || b.programmes.find((p) => p.id === c.programme_id)?.faculty === ctx.scope);
  const add = b.can_write ? h("button", { class: "btn primary small", type: "button", onclick: () => courseForm(ctx, b, prog) }, "Add a course") : null;
  const byCat = {};
  courses.forEach((c) => { byCat[c.category] = (byCat[c.category] || 0) + c.credits; });
  const progs = b.programmes.filter((p) => !ctx.scope || p.faculty === ctx.scope);
  const queue = queuePane({
    title: "Course catalogue", searchLabel: "Search code, title or programme", key: (c) => c.id, action: add,
    filters: [
      { id: "programme", label: "Programmes", all: "Programme", initial: prog ? String(prog) : "", options: progs.map((p) => [String(p.id), p.title]) },
      { id: "category", label: "Categories", all: "Category", options: b.categories.map((c) => [c.code, CAT_SHORT[c.code] || c.label]) },
      { id: "semester", label: "Semesters", all: "Semester", options: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => [String(n), `Semester ${n}`]) },
    ],
    sort: [{ id: "semester", label: "Semester" }, { id: "code", label: "Code" }, { id: "title", label: "Title, A to Z" }, { id: "-credits", label: "Most credits" }],
    fetch: async ({ q, filters, page, size, sort }) => {
      const p = new URLSearchParams({ page: page + 1, page_size: size, q, sort: sort || "semester", category: filters.category || "", ...(filters.semester ? { semester: filters.semester } : {}),
        ...(filters.programme ? { programme: filters.programme } : {}), ...(ctx.scope ? { scope: ctx.scope } : {}) });
      const r = await api(`/api/courses?${p}`);
      return { items: r.items, total: r.total };
    },
    row: (c) => ({ meta: [h("span", { class: "chip" }, CAT_SHORT[c.category] || c.category), c.iks ? h("span", { class: "chip seal" }, "IKS") : null, h("span", {}, `Semester ${c.semester}`)].filter(Boolean),
      title: `${c.code}, ${c.title}`, aside: `${c.credits} cr`, sub: `${c.programme_code || ""}${c.teacher_code ? `. Taught by ${c.teacher_code}` : ". No teacher assigned"}. L-T-P ${c.lecture}-${c.tutorial}-${c.practical}, ${c.outcomes || "no"} outcomes`,
      tone: c.teacher_code ? "" : "warn" }),
    empty: empty("No course recorded yet.", "Add the courses of a programme; its credit structure is then computed from them.", add),
    onPick: async (c) => {
      if (!c) { bench.show(overview); return; }
      bench.show(inspectorPane({ title: `${c.code} ${c.title}`, sub: "Loading course details…" }));
      bench.show(await coursePane(ctx, c.id, b, () => queue.clear()));
    },
  });
  const overview = inspectorPane({ title: prog ? "Credits by category" : "Credits across the listed courses",
    sub: prog ? "This programme's credit structure is the sum of its courses; nothing is typed into the structure once a programme has courses."
      : "Every programme together, not one programme's structure. Each programme's NEP credit structure is on the Programmes tab.",
    tabs: [{ id: "c", label: "By category", render: () => Object.keys(byCat).length ? h("div", { class: "stack" },
      strip(Object.entries(byCat).map(([k, v]) => ({ label: CAT_SHORT[k] || k, value: String(v), meta: "credits" }))),
      h("p", { class: "small muted" }, `${courses.length} courses, ${courses.reduce((n, c) => n + c.credits, 0)} credits${prog ? " in this programme" : ctx.scope ? " in this faculty" : ""}.`))
      : empty("No course recorded yet.", "Add the courses of a programme; its credit structure is then computed from them.", add) }] });
  const bench = workbench(queue, overview);
  return bench.el;
}

function courseForm(ctx, b, prog) {
  const progs = b.programmes.filter((p) => !ctx.scope || p.faculty === ctx.scope);
  const { close } = drawer("Add a course", form([
    field("Programme", select("programme_id", progs.map((p) => [String(p.id), p.title]), prog || progs[0]?.id)),
    h("div", { class: "field-row" },
      field("Code", h("input", { name: "code", required: true, maxlength: 20 })),
      field("Semester", h("input", { name: "semester", type: "number", min: 1, max: 12, required: true, value: 1 }))),
    field("Title", h("input", { name: "title", required: true, maxlength: 160 })),
    h("div", { class: "field-row" },
      field("Category", select("category", b.categories.map((c) => [c.code, c.label]))),
      field("Credits", h("input", { name: "credits", type: "number", min: 0, max: 30, required: true, value: 4 }))),
    h("div", { class: "field-row" },
      field("Lecture hours a week", h("input", { name: "lecture", type: "number", min: 0, max: 20, value: 3 })),
      field("Tutorial", h("input", { name: "tutorial", type: "number", min: 0, max: 10, value: 0 })),
      field("Practical", h("input", { name: "practical", type: "number", min: 0, max: 30, value: 0 }))),
    field("Teacher", select("teacher_id", [["", "Not assigned"], ...b.faculty.map((f) => [String(f.id), `${f.code}, ${f.designation}`])])),
    h("label", { class: "check" }, h("input", { type: "checkbox", name: "iks" }), " An Indian Knowledge Systems course"),
  ], "Add the course", async (fd) => {
    const r = await api("/api/courses", { method: "POST", body: { programme_id: Number(fd.get("programme_id")), code: fd.get("code"), title: fd.get("title"),
      semester: Number(fd.get("semester")), category: fd.get("category"), credits: Number(fd.get("credits")), iks: fd.get("iks") === "on",
      lecture: Number(fd.get("lecture")), tutorial: Number(fd.get("tutorial")), practical: Number(fd.get("practical")), teacher_id: fd.get("teacher_id") ? Number(fd.get("teacher_id")) : null } });
    close(); toast(`Added. The programme now totals ${r.evaluation.total} credits.`); ctx.reload();
  }), { subtitle: "Course catalogue" });
}

async function coursePane(ctx, id, b, back) {
  const d = await api(`/api/courses/${id}`);
  const c = d.course, at = d.attainment;
  const canOutcomes = b?.can_write;
  return inspectorPane({
    title: `${c.code} ${c.title}`,
    sub: `${c.programme}, semester ${c.semester}`,
    back,
    chips: [h("span", { class: "chip" }, CAT_SHORT[c.category] || c.category), c.iks ? h("span", { class: "chip seal" }, "IKS") : null].filter(Boolean),
    actions: canOutcomes ? [h("button", { class: "btn small primary", type: "button", onclick: () => outcomesForm(ctx, d) }, d.outcomes.length ? "Edit outcomes" : "Record outcomes")] : [],
    tabs: [
      { id: "s", label: "Course summary", render: () => h("div", { class: "stack-lg" },
        h("dl", { class: "kv" },
          h("dt", {}, "Programme"), h("dd", {}, c.programme),
          h("dt", {}, "Semester and category"), h("dd", {}, `Semester ${c.semester}, ${CAT_SHORT[c.category] || c.category}${c.iks ? ", Indian Knowledge Systems" : ""}`),
          h("dt", {}, "Credits and hours"), h("dd", {}, `${c.credits} credits; L-T-P ${c.lecture}-${c.tutorial}-${c.practical}`),
          h("dt", {}, "Teacher"), h("dd", {}, c.teacher_code ? `${c.teacher_code} (${c.teacher_name})` : "Not assigned"),
          h("dt", {}, "Timetable"), h("dd", {}, d.timetable.length ? d.timetable.map((t) => `${t.section}: ${["Mon", "Tue", "Wed", "Thu", "Fri", "Sat"][t.day - 1]} P${t.slot} in ${t.room}`).join("; ") : "Not timetabled"),
          h("dt", {}, "Source"), h("dd", {}, srcTag(c.source_id) || c.source_id))) },
      { id: "o", label: `Outcomes (${d.outcomes?.length || 0})`, render: () => h("div", { class: "stack-lg" }, attainmentBlock(at)) },
    ],
  });
}

async function courseDrawer(ctx, id, b) {
  const d = await api(`/api/courses/${id}`);
  const c = d.course, at = d.attainment;
  const canOutcomes = b?.can_write;
  drawer(`${c.code} ${c.title}`, h("div", { class: "stack-lg" },
    h("dl", { class: "kv" },
      h("dt", {}, "Programme"), h("dd", {}, c.programme),
      h("dt", {}, "Semester and category"), h("dd", {}, `Semester ${c.semester}, ${CAT_SHORT[c.category] || c.category}${c.iks ? ", Indian Knowledge Systems" : ""}`),
      h("dt", {}, "Credits and hours"), h("dd", {}, `${c.credits} credits; L-T-P ${c.lecture}-${c.tutorial}-${c.practical}`),
      h("dt", {}, "Teacher"), h("dd", {}, c.teacher_code ? `${c.teacher_code} (${c.teacher_name})` : "Not assigned"),
      h("dt", {}, "Timetable"), h("dd", {}, d.timetable.length ? d.timetable.map((t) => `${t.section}: ${["Mon", "Tue", "Wed", "Thu", "Fri", "Sat"][t.day - 1]} P${t.slot} in ${t.room}`).join("; ") : "Not timetabled"),
      h("dt", {}, "Source"), h("dd", {}, srcTag(c.source_id) || c.source_id)),
    attainmentBlock(at),
    canOutcomes ? h("button", { class: "btn", type: "button", onclick: () => outcomesForm(ctx, d) }, d.outcomes.length ? "Edit outcomes and the CO-PO map" : "Record outcomes and the CO-PO map") : null),
  { subtitle: "Course" });
}

function attainmentBlock(at) {
  if (!at.cos.length) return h("p", { class: "muted" }, "No course outcomes recorded yet.");
  const lvl = (x) => (x === null || x === undefined ? h("span", { class: "muted" }, "–") : String(x));
  return h("div", { class: "stack" },
    h("h3", {}, "Course outcomes and attainment"),
    h("div", { class: "table-wrap" }, h("table", {},
      h("thead", {}, h("tr", {}, h("th", {}, "CO"), h("th", { class: "num" }, "Internal"), h("th", { class: "num" }, "End-semester"), h("th", { class: "num" }, "Attainment (0 to 3)"))),
      h("tbody", {}, at.cos.map((r) => h("tr", {},
        h("td", { class: "wrap" }, h("strong", {}, r.co), h("span", { class: "sub" }, r.text)),
        h("td", { class: "num" }, r.internal.pct === null ? h("span", { class: "muted" }, "No result") : [`${r.internal.pct}%`, h("span", { class: "sub" }, `level ${r.internal.level}`)]),
        h("td", { class: "num" }, r["end-semester"].pct === null ? h("span", { class: "muted" }, "No result") : [`${r["end-semester"].pct}%`, h("span", { class: "sub" }, `level ${r["end-semester"].level}`)]),
        h("td", { class: "num" }, lvl(r.attainment))))))),
    at.pos.length ? h("div", { class: "table-wrap" }, h("table", {},
      h("thead", {}, h("tr", {}, h("th", {}, "Programme outcome"), h("th", { class: "num" }, "Attainment (0 to 3)"), h("th", {}, "From"))),
      h("tbody", {}, at.pos.map((p) => h("tr", {}, h("td", {}, h("strong", {}, p.po)), h("td", { class: "num" }, String(p.attainment)),
        h("td", { class: "wrap" }, p.from.map((f) => `map ${f.level} × CO ${f.co_attainment}`).join("; "))))))) : null,
    h("ol", { class: "steps small" }, at.method.steps.map((s) => h("li", {}, s))),
    h("p", { class: "small muted" }, at.method.note));
}

function outcomesForm(ctx, d) {
  const rows = (d.outcomes.length ? d.outcomes : [{ code: "CO1", text: "" }, { code: "CO2", text: "" }, { code: "CO3", text: "" }]).map((o) => ({ ...o }));
  const map = {};
  d.attainment.map.forEach((m) => { map[`${m.co}|${m.po}`] = m.level; });
  const host = h("div", { class: "stack" });
  function render() {
    host.replaceChildren(
      ...rows.map((o, i) => h("div", { class: "field-row" },
        field(`Code ${i + 1}`, h("input", { value: o.code, maxlength: 10, oninput: (e) => { o.code = e.target.value; }, style: { maxWidth: "96px" } })),
        field("Outcome", h("input", { value: o.text, maxlength: 300, oninput: (e) => { o.text = e.target.value; } })))),
      h("button", { class: "btn small", type: "button", onclick: () => { rows.push({ code: `CO${rows.length + 1}`, text: "" }); render(); } }, "Add an outcome"),
      d.pos.length ? h("div", { class: "table-wrap" }, h("table", {},
        h("thead", {}, h("tr", {}, h("th", {}, "CO"), ...d.pos.map((p) => h("th", { class: "num", title: p.text }, p.code)))),
        h("tbody", {}, rows.map((o) => h("tr", {}, h("td", {}, o.code), ...d.pos.map((p) => h("td", { class: "num" },
          select("m", [["", "–"], ["1", "1"], ["2", "2"], ["3", "3"]], map[`${o.code}|${p.code}`] || "", { "aria-label": `${o.code} to ${p.code}`, onchange: (e) => { map[`${o.code}|${p.code}`] = e.target.value ? Number(e.target.value) : null; } }))))))))
        : h("p", { class: "small muted" }, "This programme has no programme outcomes recorded, so the CO-PO map waits for them."));
  }
  render();
  const { close } = drawer("Outcomes and the CO-PO map", form([host], "Save outcomes", async () => {
    const outcomes = rows.filter((o) => o.code.trim() && o.text.trim());
    const mapping = Object.entries(map).filter(([, v]) => v).map(([k, v]) => ({ co: k.split("|")[0], po: k.split("|")[1], level: v }))
      .filter((m) => outcomes.some((o) => o.code === m.co));
    await api(`/api/courses/${d.course.id}/outcomes`, { method: "PUT", body: { outcomes, mapping } });
    close(); toast("Outcomes saved. The ledger records them."); ctx.reload();
  }), { subtitle: `${d.course.code} ${d.course.title}` });
}

// ------------------------------------------------ outcomes across a programme
export async function outcomesTab(ctx) {
  const prog = ctx.query.programme ? Number(ctx.query.programme) : null;
  const b = await backbone(ctx, prog);
  const withCos = b.courses.filter((c) => c.outcomes);
  // 14.1: attainment from the ribbon's year; when that year has no results yet, every year, and the page says so.
  const ly = ctx.lens?.year;
  let details = await Promise.all(withCos.map((c) => api(`/api/courses/${c.id}${ly ? `?year=${ly}` : ""}`)));
  const yearHasResults = details.some((d) => d.attainment.assessments);
  if (ly && !yearHasResults) details = await Promise.all(withCos.map((c) => api(`/api/courses/${c.id}`)));
  const yearNote = ly ? (yearHasResults ? `From the ${ly} assessments.` : `No assessment results are recorded for ${ly}; showing every year.`) : "";
  const poAgg = {};
  details.forEach((d) => d.attainment.pos.forEach((p) => { (poAgg[p.po] ||= []).push({ course: d.course.code, value: p.attainment }); }));
  const pos = Object.entries(poAgg).sort((a, b) => Number(a[0].slice(2)) - Number(b[0].slice(2)))
    .map(([po, v]) => ({ po, value: +(v.reduce((n, x) => n + x.value, 0) / v.length).toFixed(2), courses: v }));
  return h("div", { class: "stack-lg" },
    h("p", { class: "notice", role: "note" }, "Attainment is computed from class-level assessment results: how many students attempted each outcome's questions and how many reached the target mark. ",
      "No individual student's marks are kept here."),
    h("section", { class: "panel flush" },
      h("div", { class: "panel-head" }, h("div", {}, h("h2", {}, "Programme outcome attainment"), h("p", {}, pos.length ? `Average over ${withCos.length} courses with recorded outcomes and results. ${yearNote}` : yearNote)),
        programmeSelect(ctx, b, prog, "academics/outcomes")),
      pos.length ? dataTable({ caption: "PO attainment", rows: pos, columns: [
        { key: "po", label: "Outcome", render: (p) => h("strong", {}, p.po) },
        { key: "value", label: "Attainment (0 to 3)", num: true },
        { key: "bar", label: "", render: (p) => h("div", { style: { width: "140px" } }, meter((100 * p.value) / 3, p.value < 1.5 ? "warn" : "")) },
        { key: "from", label: "From courses", render: (p) => p.courses.map((c) => `${c.course} ${c.value}`).join(", ") },
      ] }) : empty("No outcome has results yet.", "Record a course's outcomes, map them to programme outcomes, and enter assessment results.")),
    h("section", { class: "panel flush" },
      h("div", { class: "panel-head" }, h("h2", {}, "Courses with outcomes")),
      withCos.length ? dataTable({ caption: "Courses with outcomes", rows: details.map((d) => ({ ...d.course, at: d.attainment })), onOpen: (c) => courseDrawer(ctx, c.id, b), columns: [
        { key: "code", label: "Code", render: (c) => h("strong", {}, c.code) },
        { key: "title", label: "Course", title: true, render: (c) => titleCell(c.title, c.programme) },
        { key: "cos", label: "COs", num: true, render: (c) => String(c.at.cos.length) },
        { key: "low", label: "Below level 2", num: true, render: (c) => { const n = c.at.cos.filter((r) => r.attainment !== null && r.attainment < 2).length; return n ? h("span", { class: "chip warn" }, String(n)) : "0"; } },
        { key: "assess", label: "Assessments", num: true, render: (c) => String(c.at.assessments) },
      ] }) : empty("No course has outcomes yet.")));
}

// ------------------------------------------------ timetable
export async function timetableTab(ctx) {
  const b = await backbone(ctx);
  const inScope = b.sections.filter((s) => !ctx.scope || b.programmes.find((p) => p.id === s.programme_id)?.faculty === ctx.scope);
  // 14.1: sections of the ribbon's year; when that year has none, every year, with a note.
  const ly = ctx.lens?.year;
  const ofYear = ly ? inScope.filter((s) => s.year === ly) : inScope;
  const sections = ofYear.length ? ofYear : inScope;
  const tNote = ly && !ofYear.length && inScope.length ? `No section is set up for ${ly}; showing the sections of ${[...new Set(inScope.map((s) => s.year))].sort().join(", ")}.` : "";
  const sec = sections.find((s) => s.id === Number(ctx.query.section)) || sections[0];
  const view = ctx.query.view || "section";
  const teacher = b.faculty.find((f) => f.id === Number(ctx.query.teacher));
  const t = sec || teacher ? await api(view === "teacher" && teacher ? `/api/timetable?teacher=${teacher.id}` : `/api/timetable?section=${sec.id}`) : { slots: [], days: b.days };
  const cell = (d, p) => t.slots.find((x) => x.day === d && x.slot === p);
  const sel = select("section", sections.map((s) => [String(s.id), `${s.programme}, semester ${s.semester}, section ${s.name} (${s.year})`]), sec?.id,
    { "aria-label": "Section", onchange: () => { location.hash = ctx.href("academics/timetable", { section: sel.value }); } });
  const tsel = select("teacher", [["", "A teacher's week"], ...b.faculty.filter((f) => f.hours).map((f) => [String(f.id), `${f.code} (${f.hours} h)`])], teacher?.id || "",
    { "aria-label": "Teacher", onchange: () => { location.hash = ctx.href("academics/timetable", tsel.value ? { view: "teacher", teacher: tsel.value } : {}); } });
  const grid = h("div", { class: "table-wrap" }, h("table", { class: "tt" },
    h("thead", {}, h("tr", {}, h("th", {}, "Period"), t.days.map((d) => h("th", {}, d.slice(0, 3))))),
    h("tbody", {}, Array.from({ length: 8 }, (_, i) => i + 1).map((p) => h("tr", {}, h("th", { scope: "row" }, `P${p}`),
      t.days.map((_, di) => { const x = cell(di + 1, p);
        return h("td", { class: x ? "busy" : "" }, x ? h("button", { class: "tt-slot", type: "button", title: `${x.course}, ${x.teacher}, ${x.room}`, onclick: () => slotDrawer(ctx, b, x) },
          h("strong", {}, x.course_code), h("span", { class: "sub" }, view === "teacher" ? `${x.section}, ${x.room}` : `${x.teacher}, ${x.room}`))
          : b.can_write && sec && view !== "teacher" ? h("button", { class: "tt-free", type: "button", "aria-label": `Add a period on ${t.days[di]}, period ${p}`, onclick: () => addSlot(ctx, b, sec, di + 1, p) }, "+") : ""); }))))));
  return h("div", { class: "stack-lg" },
    h("section", { class: "panel flush" },
      h("div", { class: "panel-head" }, h("div", {}, h("h2", {}, view === "teacher" && teacher ? `${teacher.code}: ${teacher.hours} hours a week` : "Section timetable"),
        h("p", {}, `A period cannot be saved if its teacher, room or section is already busy at that time. ${tNote}`)),
        h("div", { class: "actions" }, sections.length ? sel : null, tsel)),
      sections.length || teacher ? grid : empty("No section is set up yet.", "Sections are added per programme, semester and year.")),
    h("section", { class: "panel flush" },
      h("div", { class: "panel-head" }, h("h2", {}, "Rooms")),
      dataTable({ caption: "Rooms", rows: b.rooms, columns: [
        { key: "code", label: "Room", render: (r) => h("strong", {}, r.code) },
        { key: "name", label: "Name", title: true },
        { key: "kind", label: "Kind" },
        { key: "capacity", label: "Seats", num: true },
      ] })));
}

function addSlot(ctx, b, sec, day, slot) {
  const courses = b.courses.filter((c) => c.programme_id === sec.programme_id && c.semester === sec.semester);
  // 14.1: the clash is named as soon as a teacher or room is chosen, before anything is saved.
  const verdictEl = h("p", { class: "small muted", role: "status" }, "Checking the teacher, room and section…");
  const teacherSel = select("teacher_id", b.faculty.map((f) => [String(f.id), `${f.code}, ${f.designation} (${f.hours} h now)`]), courses[0]?.teacher_id);
  const roomSel = select("room_id", b.rooms.map((r) => [String(r.id), `${r.code} ${r.name} (${r.capacity} seats)`]));
  const check = async () => {
    try {
      const r = await api(`/api/timetable/check?${new URLSearchParams({ section: sec.id, teacher: teacherSel.value, room: roomSel.value, day, slot })}`);
      verdictEl.className = r.clash ? "notice bad" : "small ok-text";
      verdictEl.textContent = r.clash ? `${r.clash} Choose another teacher or room.` : "No clash: the teacher, room and section are free at this time.";
    } catch (err) { verdictEl.textContent = err.message; }
  };
  teacherSel.addEventListener("change", check); roomSel.addEventListener("change", check);
  setTimeout(check, 0);
  const { close } = drawer(`Add a period: ${b.days[day - 1]}, period ${slot}`, form([
    field("Course", select("course_id", courses.map((c) => [String(c.id), `${c.code} ${c.title}`]))),
    field("Teacher", teacherSel),
    field("Room", roomSel),
    verdictEl,
  ], "Add the period", async (fd) => {
    await api("/api/timetable", { method: "POST", body: { section_id: sec.id, course_id: Number(fd.get("course_id")), teacher_id: Number(fd.get("teacher_id")),
      room_id: Number(fd.get("room_id")), day, slot } });
    close(); toast("Added. The ledger records it."); ctx.reload();
  }), { subtitle: `${sec.programme}, section ${sec.name}` });
}

function slotDrawer(ctx, b, x) {
  const { close } = drawer(`${x.course_code} ${x.course}`, h("div", { class: "stack-lg" },
    h("dl", { class: "kv" },
      h("dt", {}, "When"), h("dd", {}, `${b.days[x.day - 1]}, period ${x.slot}`),
      h("dt", {}, "Section"), h("dd", {}, `Semester ${x.semester}, section ${x.section} (${x.strength} students)`),
      h("dt", {}, "Teacher"), h("dd", {}, x.teacher),
      h("dt", {}, "Room"), h("dd", {}, `${x.room} (${x.capacity} seats)`)),
    b.can_write ? h("button", { class: "btn danger", type: "button", onclick: async () => {
      await api(`/api/timetable/${x.id}`, { method: "DELETE" }); close(); toast("Removed. The ledger records it."); ctx.reload();
    } }, "Remove this period") : null), { subtitle: "Timetable" });
}

// ------------------------------------------------ faculty profiles
export async function facultyProfiles(ctx) {
  const b = await backbone(ctx);
  const rows = b.faculty.filter((f) => !ctx.scope || f.faculty === ctx.scope);
  // 14.1: the roster as a matrix by school: how many teach, the share with a doctorate, the mean weekly hours against the
  // norm, and who is over the norm or has no period on the timetable. Feeds NAAC 2.4 and the NIRF FSR and FQ checks.
  const schools = [...new Set(rows.map((f) => f.faculty))].sort();
  const stat = (list) => {
    const taught = list.filter((f) => f.hours);
    return { n: list.length, phd: list.length ? Math.round((100 * list.filter((f) => f.qualification === "Ph.D.").length) / list.length) : null,
      hours: taught.length ? (taught.reduce((n, f) => n + f.hours, 0) / taught.length).toFixed(1) : null,
      over: list.filter((f) => f.hours > f.norm).length, idle: list.filter((f) => !f.hours).length };
  };
  const matrix = h("section", { class: "panel flush" },
    h("div", { class: "panel-head" }, h("div", {}, h("h2", {}, "Workload by school"),
      h("p", {}, "Doctorate share, mean weekly hours of those teaching, and teachers over the norm or without a period on the timetable."))),
    rows.length ? h("div", { class: "table-wrap" }, h("table", { class: "table compact" },
      h("thead", {}, h("tr", {}, h("th", { scope: "col" }, "School"), h("th", { scope: "col", class: "num" }, "Teachers"), h("th", { scope: "col", class: "num" }, "With a Ph.D."),
        h("th", { scope: "col", class: "num" }, "Mean hours a week"), h("th", { scope: "col", class: "num" }, "Over the norm"), h("th", { scope: "col", class: "num" }, "No period yet"))),
      h("tbody", {}, [...schools.map((sc) => [ctx.facultyName(sc), stat(rows.filter((f) => f.faculty === sc))]), ...(schools.length > 1 ? [["All schools", stat(rows)]] : [])].map(([name, x]) =>
        h("tr", {}, h("th", { scope: "row" }, name), h("td", { class: "num" }, String(x.n)), h("td", { class: "num" }, x.phd === null ? "–" : `${x.phd}%`),
          h("td", { class: "num" }, x.hours ?? "–"), h("td", { class: "num" }, x.over ? h("span", { class: "chip warn" }, String(x.over)) : "0"),
          h("td", { class: "num" }, String(x.idle))))))) : empty("No faculty profile yet."));
  return h("div", { class: "stack-lg" }, matrix, h("section", { class: "panel flush" },
    h("div", { class: "panel-head" }, h("div", {}, h("h2", {}, "Faculty profiles"),
      h("p", {}, "Workload is read from the timetable; courses from the catalogue; publications from the research register. Demonstration profiles carry codes, not names.")),
      b.can_write_faculty ? h("button", { class: "btn", type: "button", onclick: () => facultyForm(ctx, b) }, "Add a profile") : null),
    rows.length ? dataTable({ caption: "Faculty profiles", rows, onOpen: (f) => profileDrawer(ctx, f.id, b), columns: [
      { key: "code", label: "Code", sort: (f) => f.code, render: (f) => h("strong", {}, f.code) },
      { key: "designation", label: "Designation", title: true, sort: (f) => f.designation, render: (f) => titleCell(f.designation, f.department, srcTag(f.source_kind === "demonstration" ? "DEMO-V6" : f.source_id)) },
      { key: "qualification", label: "Qualification" },
      { key: "experience", label: "Years", num: true },
      { key: "hours", label: "Hours a week", num: true, sort: (f) => f.hours, render: (f) => f.hours ? h("span", { class: f.hours > f.norm ? "chip warn" : "" }, `${f.hours} of ${f.norm}`) : h("span", { class: "muted" }, "None") },
      { key: "courses", label: "Courses", num: true, render: (f) => String(f.courses.length) },
    ] }) : empty("No faculty profile yet.")));
}

function facultyForm(ctx, b) {
  const { close } = drawer("Add a faculty profile", form([
    h("div", { class: "field-row" }, field("Code", h("input", { name: "code", required: true, maxlength: 20 })), field("Name", h("input", { name: "name", required: true, maxlength: 120 }))),
    h("div", { class: "field-row" }, field("Designation", select("designation", b.designations.map((d) => [d, d]))), field("Qualification", select("qualification", b.qualifications.map((d) => [d, d])))),
    h("div", { class: "field-row" }, field("Faculty", select("faculty", ctx.faculties.map((f) => [f.code, f.name]), ctx.scope)), field("Department", h("input", { name: "department", required: true }))),
    h("div", { class: "field-row" }, field("Years of experience", h("input", { name: "experience", type: "number", min: 0, max: 60, step: "0.5", value: 0 })), field("Joined on", h("input", { name: "joined_on", type: "date" }))),
  ], "Add the profile", async (fd) => {
    await api("/api/faculty", { method: "POST", body: { code: fd.get("code"), name: fd.get("name"), designation: fd.get("designation"), qualification: fd.get("qualification"),
      faculty: fd.get("faculty"), department: fd.get("department"), experience: Number(fd.get("experience")), joined_on: fd.get("joined_on") || null } });
    close(); toast("Profile added."); ctx.reload();
  }), { subtitle: "Faculty" });
}

async function profileDrawer(ctx, id, b) {
  const d = await api(`/api/faculty/${id}`);
  const p = d.profile;
  const year = (() => { const n = new Date(); const y = n.getMonth() >= 5 ? n.getFullYear() : n.getFullYear() - 1; return `${y}-${String(y + 1).slice(2)}`; })();
  const prepare = b.can_write_faculty && !d.appraisals.some((a) => a.year === year) ? form([
    field("Student feedback (0 to 5)", h("input", { name: "feedback", type: "number", min: 0, max: 5, step: "0.1" }), "Optional. From the course feedback survey."),
    field("Remarks", h("textarea", { name: "remarks", required: true, minlength: 3, maxlength: 2000 })),
  ], `Prepare the ${year} appraisal`, async (fd) => {
    await api(`/api/faculty/${id}/appraisal`, { method: "POST", body: { year, feedback: fd.get("feedback") ? Number(fd.get("feedback")) : null, remarks: fd.get("remarks") } });
    close(); toast("Prepared. A second officer approves it."); ctx.reload();
  }) : null;
  const { close } = drawer(`${p.code}: ${p.designation}`, h("div", { class: "stack-lg" },
    h("dl", { class: "kv" },
      h("dt", {}, "Name"), h("dd", {}, p.name),
      h("dt", {}, "Department"), h("dd", {}, `${p.department}, ${ctx.facultyName(p.faculty)}`),
      h("dt", {}, "Qualification and experience"), h("dd", {}, `${p.qualification}; ${p.experience} years`),
      h("dt", {}, "Teaching this week"), h("dd", {}, `${p.hours} hours against a norm of ${p.norm} (UGC Regulations 2018)`),
      h("dt", {}, "Courses"), h("dd", {}, p.courses.length ? p.courses.map((c) => `${c.code} ${c.title}`).join("; ") : "None"),
      h("dt", {}, "Publications"), h("dd", {}, `${p.publications} in the research register`)),
    h("div", { class: "stack" }, h("h3", {}, "Appraisals"),
      d.appraisals.length ? h("ul", { class: "files" }, d.appraisals.map((a) => h("li", {},
        h("strong", {}, a.year), ` ${a.state === "approved" ? `approved by ${a.approved_by}` : `prepared by ${a.prepared_by}, waiting for a second officer`}`,
        h("span", { class: "sub" }, `${a.computed.weekly_hours} hours a week; ${a.computed.courses.length} courses; ${a.computed.publications} publications; feedback ${a.feedback ?? "not recorded"}. ${a.remarks}`),
        a.state === "prepared" && b.can_approve && a.prepared_by !== ctx.user.login ? h("button", { class: "btn small", type: "button", onclick: async () => {
          await api(`/api/appraisals/${a.id}/approve`, { method: "POST" }); close(); toast("Appraisal approved."); ctx.reload();
        } }, "Approve") : null))) : h("p", { class: "muted" }, "No appraisal yet.")),
    prepare), { subtitle: "Faculty profile" });
}

// ------------------------------------------------ NEP 2020 return (PRAMAAN)
const NEP_KIND = { answered: "ok", records: "", later: "", open: "warn" };
export async function nepTab(ctx) {
  const year = ctx.query.year || ctx.lens?.year || "2025-26";
  const o = await api(`/api/nep?year=${year}`);
  const area = Number(ctx.query.area) || 0;
  const params = o.parameters.filter((p) => !area || p.area === area);
  const sel = select("area", [["0", "All twelve thrust areas"], ...o.areas.map((a) => [String(a.n), `${a.n}. ${a.title}`])], String(area),
    { "aria-label": "Thrust area", onchange: () => { location.hash = ctx.href("academics/nep", { area: sel.value === "0" ? "" : sel.value }); } });
  const want = ctx.query.open;
  if (want) setTimeout(() => nepDrawer(ctx, want, year, o), 0);
  const yearLinks = (o.answer_years || []).filter((y) => y !== year);
  return h("div", { class: "stack-lg" },
    h("p", { class: "notice", role: "note" }, `The state NEP 2020 return (from PRAMAAN): ${o.count} parameters in twelve thrust areas. `,
      `${o.fed} are answered, at least in part, by records already in the console; each shows those records. The rest are answered by an officer with evidence.`,
      yearLinks.length ? [" Saved answers also exist for: ", ...yearLinks.flatMap((y, i) => [i ? ", " : null, h("a", { href: ctx.href("academics/nep", { year: y, area: area || "" }) }, y)])] : null),
    h("section", { class: "panel flush" },
      h("div", { class: "panel-head" }, h("div", {}, h("h2", {}, "Thrust areas"), h("p", {}, `For ${year}. Answered: ${o.totals.answered}; records found, answer pending: ${o.totals.records}; later phase: ${o.totals.later}; nothing yet: ${o.totals.open}.`)),
        h("a", { class: "btn small", href: `/api/nep-return.csv?year=${year}`, download: `NEP-2020-return-${year}-draft.csv` }, "CSV")),
      dataTable({ caption: "Thrust areas", rows: o.areas, onOpen: (a) => { location.hash = ctx.href("academics/nep", { area: a.n }); }, columns: [
        { key: "n", label: "Area", render: (a) => h("strong", {}, String(a.n)) },
        { key: "title", label: "Thrust area", title: true, render: (a) => titleCell(a.title, `Answered by ${ctx.officeName(a.office)}`) },
        { key: "parameters", label: "Parameters", num: true },
        { key: "fed", label: "Fed by records", num: true },
        { key: "answered", label: "Answered", num: true, render: (a) => `${a.counts.answered} of ${a.parameters}` },
        { key: "bar", label: "", render: (a) => h("div", { style: { width: "100px" } }, meter((100 * a.counts.answered) / a.parameters)) },
      ] })),
    h("section", { class: "panel flush" },
      h("div", { class: "panel-head" }, h("h2", {}, "Parameters"), sel),
      dataTable({ caption: "NEP parameters", rows: params, pageSize: 15, onOpen: (p) => nepDrawer(ctx, p.id, year, o), columns: [
        { key: "id", label: "No.", sort: (p) => p.area * 1000 + p.q, render: (p) => h("strong", {}, p.id) },
        { key: "text", label: "Question", title: true, render: (p) => titleCell(p.text, p.feeds.length ? p.feeds.map((f) => `${f.label}: ${f.value ?? "none"}`).join(". ") : null) },
        { key: "kind", label: "Kind" },
        { key: "answer", label: "Answer", render: (p) => p.answer ? p.answer.value.slice(0, 40) : p.suggests ? h("span", { class: "muted" }, `Records suggest ${p.suggests}`) : "" },
        { key: "state", label: "Status", sort: (p) => p.state, render: (p) => h("span", { class: `chip ${NEP_KIND[p.state]}` }, o.state_labels[p.state]) },
      ] })));
}

async function nepDrawer(ctx, id, year, o) {
  const p = await api(`/api/nep/${id}?year=${year}`);
  const can = o.writable.includes(p.office) || o.writable.includes("QUALITY");
  const input = p.kind === "yes/no" ? select("value", [["", "Choose"], ["Yes", "Yes"], ["No", "No"], ["Not applicable", "Not applicable"]], p.answer?.value || p.suggests || "")
    : h("textarea", { name: "value", rows: 4, maxlength: 2000 }, p.answer?.value || "");
  const answerForm = can ? form([
    field(p.kind === "table" ? "Answer (summary; attach the filled table as evidence)" : "Answer", input, p.suggests && !p.answer ? `The records below suggest ${p.suggests}. Check before saving.` : null),
    field("Note", h("input", { name: "note", maxlength: 500, value: p.answer?.note || "" })),
    field("Evidence file", fileInput(), p.answer?.filename ? `Current: ${p.answer.filename}. Choose a file only to replace it.` : "Optional, but the return is stronger with it."),
  ], "Save the answer", async (fd) => {
    const value = String(fd.get("value") || "").trim();
    if (!value) throw new Error("Write or choose the answer first.");
    const file = fd.get("file");
    let evidence_id = p.answer?.evidence_id || null;
    if (file && file.size) evidence_id = (await uploadEvidence(file, `NEP ${year} ${p.id}`, o.writable.includes(p.office) ? p.office : "QUALITY")).id;
    await api(`/api/nep/${p.id}/answer`, { method: "PUT", body: { year, value, note: fd.get("note") || null, evidence_id } });
    close(); toast("Saved. The ledger records the answer."); ctx.reload();
  }) : h("p", { class: "small muted" }, `Answered by ${ctx.officeName(p.office)} or the IQAC.`);
  const { close } = drawer(`NEP ${p.id}`, h("div", { class: "stack-lg" },
    h("p", {}, p.text),
    h("div", { class: "row" }, h("span", { class: `chip ${NEP_KIND[p.state]}` }, o.state_labels[p.state]), h("span", { class: "small muted" }, `Kind: ${p.kind}`)),
    h("div", { class: "stack" }, h("h3", {}, "Records that answer it"),
      p.feeds.length ? h("ul", { class: "files" }, p.feeds.map((f) => h("li", {},
        h("strong", {}, f.label), h("span", { class: "sub" }, `${f.value ?? "Nothing recorded"}${f.source ? `. Source: ${f.source}` : ""}${f.suggests ? `. Suggests ${f.suggests}` : ""}`),
        f.records.length ? h("ul", { class: "files", style: { marginTop: "4px" } }, f.records.map((r) => h("li", {}, r.route ? h("a", { href: r.route }, r.title) : h("span", { class: "path" }, r.title)))) : null)))
        : h("p", { class: "muted" }, "No console record answers this yet. An officer answers it, ideally with evidence.")),
    p.sheet ? h("div", { class: "stack" }, h("h3", {}, `Table asked for: ${p.sheet.title}`), h("p", { class: "small" }, p.sheet.columns.join("; "))) : null,
    linksBlock(ctx, p.links || [], () => { close(); nepDrawer(ctx, id, year, o); }, "nep"),
    p.answer ? verdict(true, `Answered: ${p.answer.value.slice(0, 120)}`, `By ${p.answer.entered_by}, ${fmtDate(p.answer.entered_at.slice(0, 10))}${p.answer.filename ? `, with ${p.answer.filename}` : ", without evidence"}`) : null,
    h("div", { class: "stack" }, h("h3", {}, p.answer ? "Change the answer" : "Answer it"), answerForm)),
  { subtitle: `NEP 2020 return, ${year}` });
}
