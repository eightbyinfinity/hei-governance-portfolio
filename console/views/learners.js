// Phase 5: individual students, credits to the Academic Bank of Credits, consent and retention.
// Every academic read or change passes the server's consent gate; this view shows what it allows.
import { degreeAndPlacement } from "./lifecycle.js";
import { hashText, api, dataTable, drawer, empty, field, fmtDate, form, h, icon, meter, select, src, titleCell, toast } from "../ui.js";
import { inspectorPane, queuePane, strip, workbench } from "../kit.js";

const can = (ctx, office) => ctx.user.writable_offices.includes(office);
export const seesStudents = (ctx) => ["STUDENTS", "ACADEMIC", "EXAMINATIONS", "PRIVACY"].some((o) => can(ctx, o));
const chip = (kind, text) => h("span", { class: `chip ${kind}` }, text);
const srcOf = (id) => (id === "ENTERED" ? src("entered", "Entered in the console") : src("demonstration", "Generated for the demonstration; not a real person"));
const PURPOSE = { academic: "Academic records", placement: "Placement", outreach: "Outreach and alumni" };

export function notForRole() {
  return h("section", { class: "panel" }, empty("Individual student records are not shown to your role.",
    "Under the DPDP Act, student records are seen only by the offices that work with them: admissions, academic affairs, examinations and the Data Protection Officer. Counts appear on the other tabs."));
}

function consentChip(s) {
  if (s.blocked && s.minor) return chip("bad", "Under 18: parental consent needed");
  if (s.blocked) return chip("bad", "No consent recorded");
  if (s.ask_student) return chip("warn", "Now 18: ask for own consent");
  if (s.minor) return chip("seal", "Under 18: parent consented");
  return chip("ok", "Consented");
}

// ------------------------------------------------ Students > Student records (14.0, stage 3)
// A workbench: the register on the left, paged and searched on the server (so 10,000 students load as fast as 100),
// filtered by what needs attention; the picked student on the right, in three tabs: the record and consent, courses
// and credits, and the degree and placement. Nothing academic is read for a student whose consent gate is closed.
const SHOW = [["enrolled", "Enrolled"], ["attention", "Needs attention"], ["minor", "Under 18"], ["short", "Attendance below 75%"],
  ["noapaar", "No APAAR ID"], ["former", "Former students"], ["all", "Everyone"]];

export async function recordsTab(ctx) {
  if (!seesStudents(ctx)) return notForRole();
  const first = await api(`/api/students?show=enrolled&page=1&per=15${ctx.scope ? `&scope=${ctx.scope}` : ""}`);
  const sm = first.summary;
  const queue = queuePane({
    title: "Students", searchLabel: "Search enrolment number, name or programme", pageSize: 15,
    note: `${first.term}${ctx.scope ? `, ${ctx.facultyName(ctx.scope)}` : ""}`,
    key: (x) => x.id,
    filters: [{ id: "show", label: "Show", noAll: true, initial: ctx.query.show || "enrolled", options: SHOW, test: () => true }],
    fetch: async ({ q, filters, page, size }) => {
      const r = await api(`/api/students?show=${filters.show || "enrolled"}&q=${encodeURIComponent(q)}&page=${page + 1}&per=${size}${ctx.scope ? `&scope=${ctx.scope}` : ""}${ctx.lens?.year ? `&year=${ctx.lens.year}&semester=${ctx.lens.semester || "year"}` : ""}`);
      return { items: r.students, total: r.total };
    },
    row: (x) => ({
      meta: [consentChip(x), x.source_id !== "ENTERED" ? h("span", { class: "chip warn" }, "Demo") : null].filter(Boolean),
      title: x.enrolment_no, aside: x.attendance_pct === null ? null : h("span", { class: x.attendance_pct < 75 ? "bad-text" : "" }, `${x.attendance_pct}%`),
      sub: `${x.programme_code || x.programme}, semester ${x.semester}${x.credits !== null ? `, ${x.credits} credits` : ""}${x.apaar ? "" : ", no APAAR ID"}`,
      tone: x.blocked ? "bad" : x.attendance_pct !== null && x.attendance_pct < 75 ? "warn" : "",
    }),
    onPick: async (x) => {
      if (!x) { bench.show(overview()); return; }
      bench.show(inspectorPane({ title: x.enrolment_no, sub: "Opening the record…" }));
      bench.show(await studentPane(ctx, x.id));
    },
    empty: h("div", { class: "wb-none" }, h("p", {}, "No student is recorded yet.")),
  });
  function overview() {
    return inspectorPane({
      title: `Students this term`, sub: `${first.term}. Attendance, marks, credits and transcripts are read only for students whose consent is recorded.`,
      actions: [
        can(ctx, "STUDENTS") ? h("button", { class: "btn primary small", type: "button", onclick: () => addStudent(ctx) }, icon("plus", 16), "Add a student") : null,
        can(ctx, "ACADEMIC") ? h("button", { class: "btn small", type: "button", onclick: () => attendanceDrawer(ctx) }, "Record a class") : null,
        can(ctx, "STUDENTS") ? h("button", { class: "btn small", type: "button", onclick: () => importStudents(ctx) }, "Import from Excel") : null].filter(Boolean),
      tabs: [{ id: "o", label: "Overview", render: () => h("div", { class: "stack-lg" },
        strip([
          { label: "Enrolled", value: String(sm.enrolled) },
          { label: "Under 18", value: String(sm.minors), meta: `${sm.blocked} waiting for a parent's consent`, tone: sm.blocked ? "warn" : "" },
          { label: "Attendance below 75%", value: String(sm.short_attendance), tone: sm.short_attendance ? "warn" : "" },
          { label: "Without an APAAR ID", value: String(sm.without_apaar), meta: "Their credits cannot go to ABC" },
        ]),
        h("div", { class: "wb-section" }, h("h3", {}, "What the gates do"),
          h("ul", { class: "plain-list" },
            h("li", {}, "A student under 18 is held until a parent's verified consent is recorded: no attendance, marks, credits or transcript is processed."),
            h("li", {}, "A paper below 75% attendance is held back from the examination unless a second officer condones it."),
            h("li", {}, "Credits reach the Academic Bank of Credits only against an APAAR ID, in a batch a second officer confirms."))),
        first.students.some((x) => x.source_id !== "ENTERED") ? h("p", { class: "small muted" }, "Students marked Demo are generated: codes, not names, and contact details that reach no one. ", srcOf("DEMO")) : null) }],
    });
  }
  const bench = workbench(queue, overview());
  if (Number(ctx.query.open)) setTimeout(async () => bench.show(await studentPane(ctx, Number(ctx.query.open))), 0);
  return bench.el;
}

async function addStudent(ctx) {
  const cur = await api("/api/curriculum");
  const progs = cur.programmes.map((p) => [String(p.id), `${p.title}${p.data.code ? ` (${p.data.code})` : ""}`]);
  const { close } = drawer("Add a student", form([
    field("Enrolment number", h("input", { name: "enrolment_no", required: true, maxlength: 40 })),
    field("Full name", h("input", { name: "name", required: true, maxlength: 120, autocomplete: "off" })),
    field("Date of birth", h("input", { name: "date_of_birth", type: "date", required: true }), "If the student is under 18, nothing else can be recorded until a parent's verified consent is."),
    field("Programme", select("programme_id", progs, progs[0]?.[0])),
    h("div", { class: "cols" },
      field("Admission year", h("input", { name: "admission_year", type: "number", min: 1990, max: 2100, value: new Date().getFullYear(), required: true })),
      field("Current semester", h("input", { name: "semester", type: "number", min: 1, max: 12, value: 1, required: true }))),
    field("APAAR ID", h("input", { name: "apaar_id", inputmode: "numeric", pattern: "\\d{12}", maxlength: 12, placeholder: "12 digits" }), "Optional now. Credits go to the Academic Bank of Credits only against an APAAR ID."),
    h("div", { class: "cols" },
      field("Email", h("input", { name: "email", type: "email", maxlength: 120 })),
      field("Phone", h("input", { name: "phone", maxlength: 20 }))),
    h("div", { class: "cols" },
      field("Parent or guardian", h("input", { name: "guardian_name", maxlength: 120 })),
      field("Their phone", h("input", { name: "guardian_phone", maxlength: 20 }))),
  ], "Add the student", async (fd) => {
    const body = Object.fromEntries([...fd.entries()].filter(([, v]) => v !== ""));
    for (const k of ["programme_id", "admission_year", "semester"]) body[k] = Number(body[k]);
    const r = await api("/api/students", { method: "POST", body });
    close(); toast(`Added. ${r.next}`); ctx.reload();
  }), { subtitle: "Admissions and student progression" });
}

async function attendanceDrawer(ctx) {
  let classes;
  try { classes = await api(`/api/classes${ctx.scope ? `?scope=${ctx.scope}` : ""}`); } catch (err) { toast(err.message, "bad"); return; }
  if (!classes.length) { toast("No class has students registered and still in progress.", "warn"); return; }
  const opts = classes.map((c, i) => [String(i), `${c.code} ${c.title} (${c.term}, ${c.students} students)`]);
  const list = h("div", { class: "stack" });
  const pick = select("cls", opts, "0", { "aria-label": "Class", onchange: () => fill() });
  async function fill() {
    const c = classes[Number(pick.value)];
    list.replaceChildren(h("p", { class: "small muted" }, "Loading the class list…"));
    const people = await api(`/api/classes/${c.course_id}?term=${encodeURIComponent(c.term)}`);
    const open = people.filter((s) => !s.blocked);
    list.replaceChildren(h("p", { class: "small muted" }, `Everyone is marked present. Tick the students who were absent.${open.length < people.length ? ` ${people.length - open.length} students are not listed until their consent is recorded.` : ""}`),
      h("div", { class: "checks" }, open.map((s) => h("label", { class: "check" }, h("input", { type: "checkbox", name: "absent", value: s.id }), " ", s.enrolment_no))));
  }
  fill();
  const { close } = drawer("Record a class", form([field("Class", pick), field("Date", h("input", { name: "on", type: "date", value: new Date().toISOString().slice(0, 10), required: true })), list],
    "Record attendance", async (fd) => {
      const c = classes[Number(pick.value)];
      const r = await api(`/api/courses/${c.course_id}/attendance`, { method: "POST", body: { term: c.term, on: fd.get("on"), absent: fd.getAll("absent").map(Number) } });
      close(); toast(`Recorded for ${r.marked} students${r.skipped.length ? `; ${r.skipped.length} skipped for want of consent` : ""}.`); ctx.reload();
    }), { subtitle: "Attendance counts toward the 75% rule" });
}

// ------------------------------------------------ one student
export async function openStudent(ctx, sid) {
  const want = ctx.href("students/records", { open: sid });
  if (location.hash !== want) location.hash = want; else ctx.reload();
}

export async function studentPane(ctx, sid) {
  let d;
  try { d = await api(`/api/students/${sid}`); } catch (err) { return inspectorPane({ title: "Student", tabs: [{ id: "e", label: "Record", render: () => h("p", { class: "notice bad" }, err.message) }] }); }
  const s = d.student, p = d.privacy;
  const canPrivacy = can(ctx, "PRIVACY") || can(ctx, "STUDENTS");
  const head = h("dl", { class: "kv" },
    h("dt", {}, "Programme"), h("dd", {}, `${s.programme}, semester ${s.semester}`),
    h("dt", {}, "Status"), h("dd", {}, s.status === "enrolled" ? "Enrolled" : `${s.status.charAt(0).toUpperCase() + s.status.slice(1)} on ${fmtDate(s.exit_on)}`),
    h("dt", {}, "Age"), h("dd", {}, `${s.age} `, p.minor ? chip("seal", `Under 18 until ${fmtDate(p.turns_18_on)}`) : null),
    h("dt", {}, "APAAR ID"), h("dd", {}, d.apaar ? h("span", { class: "mono" }, d.apaar) : h("span", { class: "muted" }, "Not recorded "),
      !d.has_apaar && can(ctx, "STUDENTS") ? h("button", { class: "btn small", type: "button", onclick: () => apaarDrawer(ctx, s) }, "Record it") : null),
    h("dt", {}, "Contact"), h("dd", {}, s.contact_erased_at ? h("span", { class: "muted" }, `Erased ${fmtDate(s.contact_erased_at)} under the retention schedule`)
      : [s.email, s.phone].filter(Boolean).join(", ") || h("span", { class: "muted" }, "Not recorded")),
    h("dt", {}, "Parent or guardian"), h("dd", {}, s.contact_erased_at ? h("span", { class: "muted" }, "Erased") : s.guardian_name || h("span", { class: "muted" }, "Not recorded")),
    h("dt", {}, "Source"), h("dd", {}, srcOf(s.source_id)));

  const consents = h("section", { class: "stack" },
    h("div", { class: "row between" }, h("h3", {}, "Consent"),
      canPrivacy ? h("button", { class: "btn small", type: "button", onclick: () => consentDrawer(ctx, s, p, d) }, p.minor ? "Record a parent's consent" : "Record consent") : null),
    p.blocked ? h("p", { class: "notice bad", role: "alert" }, p.blocked) : null,
    p.ask_student ? h("p", { class: "notice warn" }, "The student is now 18 and the record rests on a parent's consent. Ask the student to consent in their own name.") : null,
    p.consents.length ? h("ul", { class: "plain stack" }, p.consents.map((c) => h("li", { class: "row between" },
      h("span", {}, h("strong", {}, PURPOSE[c.purpose]), `: ${c.given_by === "parent" ? `${c.parent_name}, verified by ${c.verification}` : "the student"}, ${fmtDate(c.given_on)}, notice ${c.notice_version} `,
        c.withdrawn_on ? chip("bad", `Withdrawn ${fmtDate(c.withdrawn_on)}`) : null),
      !c.withdrawn_on && canPrivacy ? h("button", { class: "btn small", type: "button", onclick: async () => {
        try { await api(`/api/consents/${c.id}/withdraw`, { method: "POST" }); toast("Consent withdrawn. Processing for this purpose stops."); ctx.reload(); }
        catch (err) { toast(err.message, "bad"); }
      } }, "Withdraw") : null)))
      : h("p", { class: "muted" }, "No consent recorded."));

  let academic = null;
  if (!p.blocked) {
    const ru = d.rollup;
    const total = ru.programme_total;
    const actions = h("div", { class: "actions" },
      d.open_courses.length && s.status === "enrolled" && (can(ctx, "ACADEMIC") || can(ctx, "STUDENTS")) ? h("button", { class: "btn small", type: "button", onclick: async () => {
        try { const r = await api(`/api/students/${sid}/register-semester`, { method: "POST" }); toast(`Registered for ${r.added.length} courses in ${r.term}.`); openStudent(ctx, sid); }
        catch (err) { toast(err.message, "bad"); }
      } }, `Register for semester ${s.semester}`) : null,
      can(ctx, "EXAMINATIONS") && ru.terms.length ? h("button", { class: "btn small", type: "button", onclick: async () => {
        try { const t = await api(`/api/students/${sid}/transcripts`, { method: "POST" }); openTranscript(t.id); }
        catch (err) { toast(err.message, "bad"); }
      } }, "Issue a transcript") : null,
      can(ctx, "PRIVACY") ? h("button", { class: "btn small", type: "button", onclick: () => accessSummary(sid, s.enrolment_no) }, "Data summary for the student") : null);
    academic = h("section", { class: "stack-lg" },
      h("div", { class: "row between" }, h("h3", {}, "Credits"), actions),
      h("div", { class: "stack" },
        h("p", {}, h("strong", { style: { fontSize: "var(--t-fig)" } }, String(ru.earned)), ` credits earned${total ? ` of ${total} in the programme` : ""}`,
          ru.cgpa !== null ? `, CGPA ${ru.cgpa.toFixed(2)}` : ""),
        total ? meter((100 * ru.earned) / total) : null,
        h("div", { class: "row wrap" }, ru.exits.map((e) => chip(e.reached ? "ok" : "", `${e.label}: ${e.credits}`))),
        h("p", { class: "small muted" }, `Academic Bank of Credits: ${ru.abc.uploaded} uploaded, ${ru.abc.prepared} in a prepared batch, ${ru.abc.not_sent} not yet sent.`)),
      ru.terms.length ? dataTable({ caption: "Results by term", rows: ru.terms, columns: [
        { key: "term", label: "Term", title: true },
        { key: "earned", label: "Credits earned", num: true },
        { key: "sgpa", label: "SGPA", num: true, render: (t) => (t.sgpa ?? 0).toFixed(2) },
        { key: "cgpa", label: "CGPA", num: true, render: (t) => (t.cgpa ?? 0).toFixed(2) }] }) : null,
      d.registrations.length ? dataTable({ caption: "Courses", rows: d.registrations, onOpen: can(ctx, "EXAMINATIONS") ? (r) => marksDrawer(ctx, sid, r) : undefined, columns: [
        { key: "code", label: "Course", title: true, sort: (r) => `${r.semester}${r.code}`, render: (r) => titleCell(r.code, `${r.title}, ${r.term}`) },
        { key: "credits", label: "Credits", num: true },
        { key: "attendance_pct", label: "Attendance", num: true, render: (r) => r.attendance_pct === null ? "" : h("span", { class: r.attendance_pct < 75 ? "bad-text" : "" }, `${r.attendance_pct}%`) },
        { key: "grade", label: "Grade", render: (r) => r.grade ? `${r.grade} (${r.grade_point})` : h("span", { class: "muted" }, "In progress") },
        { key: "abc", label: "ABC", render: (r) => r.abc ? chip(r.abc.state === "uploaded" ? "ok" : "seal", r.abc.state === "uploaded" ? "Uploaded" : "Prepared") : r.credits_earned ? h("span", { class: "muted" }, "Not sent") : "" }] })
        : h("p", { class: "muted" }, "No course registration yet."),
      d.transcripts.length ? h("p", { class: "small" }, "Transcripts issued: ", d.transcripts.map((t, i) => [i ? ", " : "",
        h("button", { class: "btn link", type: "button", onclick: () => openTranscript(t.id) }, fmtDate(t.issued_at))])) : null);
  } else {
    academic = h("p", { class: "muted" }, "Attendance, marks, credits and transcripts are not read or shown until the consent above is recorded.");
  }
  return inspectorPane({
    title: s.enrolment_no, sub: `${s.name}, ${s.programme}`,
    chips: [consentChip({ ...p, minor: p.minor, blocked: p.blocked, ask_student: p.ask_student }), srcOf(s.source_id)],
    tabs: [
      { id: "r", label: "Record and consent", render: () => h("div", { class: "stack-lg" }, head, consents) },
      { id: "c", label: "Courses and credits", render: () => academic },
      { id: "d", label: "Degree and placement", render: async () => (p.blocked ? h("p", { class: "muted" }, "Held until the consent is recorded.") : (await degreeAndPlacement(ctx, s)) || h("p", { class: "muted" }, "Nothing yet.")) },
    ],
  });
}

function apaarDrawer(ctx, s) {
  const { close } = drawer("Record the APAAR ID", form([
    field("APAAR ID", h("input", { name: "apaar_id", inputmode: "numeric", pattern: "\\d{12}", maxlength: 12, required: true, placeholder: "12 digits" }),
      "The student's Automated Permanent Academic Account Registry ID, from DigiLocker or the ABC portal."),
  ], "Save the APAAR ID", async (fd) => {
    await api(`/api/students/${s.id}/apaar`, { method: "PUT", body: { apaar_id: fd.get("apaar_id") } });
    close(); toast("Saved. The ledger keeps only its last four digits."); ctx.reload();
  }), { subtitle: s.enrolment_no });
}

function consentDrawer(ctx, s, p, d) {
  const by = select("given_by", p.minor ? [["parent", "A parent or lawful guardian"]] : [["student", "The student"], ["parent", "A parent or lawful guardian"]], p.minor ? "parent" : "student");
  const parentBits = h("div", { class: "stack" },
    field("Parent's name", h("input", { name: "parent_name", maxlength: 120 })),
    field("How the parent's identity and age were verified", select("verification", [["", "Choose"], ["identity details already held", "Identity details already held by the university"],
      ["identity document checked", "Identity document checked by an officer"], ["DigiLocker token", "Virtual token through DigiLocker"]], ""),
      "Rule 10 of the DPDP Rules: the parent must be an identifiable adult."));
  const show = () => { parentBits.hidden = by.value !== "parent"; };
  by.addEventListener("change", show); show();
  const { close } = drawer(p.minor ? "Record a parent's consent" : "Record consent", form([
    p.minor ? h("p", { class: "notice" }, `${s.enrolment_no} is under 18. Only a parent's consent counts, and the parent's identity and age must be verified first.`) : null,
    field("Purpose", select("purpose", Object.entries(PURPOSE), "academic")),
    field("Given by", by), parentBits,
    field("Given on", h("input", { name: "given_on", type: "date", value: new Date().toISOString().slice(0, 10), required: true }), "Consent is recorded against the latest privacy notice."),
  ].filter(Boolean), "Record the consent", async (fd) => {
    const body = { purpose: fd.get("purpose"), given_by: fd.get("given_by"), given_on: fd.get("given_on") };
    if (body.given_by === "parent") { body.parent_name = fd.get("parent_name"); body.verification = fd.get("verification") || null; }
    await api(`/api/students/${s.id}/consents`, { method: "POST", body });
    close(); toast("Consent recorded. The ledger records who gave it and how it was verified."); ctx.reload();
  }), { subtitle: s.enrolment_no });
}

function marksDrawer(ctx, sid, r) {
  const { close } = drawer(`${r.code} ${r.title}`, form([
    r.attendance_pct !== null && r.attendance_pct < 75 ? h("p", { class: "notice warn" }, `Attendance is ${r.attendance_pct}%, below the 75% the regulations require.`) : null,
    h("div", { class: "cols" },
      field("Internal (out of 40)", h("input", { name: "internal", type: "number", min: 0, max: 40, step: 0.5, value: r.internal ?? "", required: true, placeholder: "0 to 40" })),
      field("End-semester (out of 60)", h("input", { name: "end_sem", type: "number", min: 0, max: 60, step: 0.5, value: r.end_sem ?? "", required: true, placeholder: "0 to 60" }))),
    h("p", { class: "small muted" }, "Grade on the UGC ten-point scale: O 90+, A+ 80, A 70, B+ 60, B 55, C 50, P 40, F below 40. Credits are earned with P or better."),
  ].filter(Boolean), "Record the marks", async (fd) => {
    const out = await api(`/api/registrations/${r.id}/marks`, { method: "PUT", body: { internal: Number(fd.get("internal")), end_sem: Number(fd.get("end_sem")) } });
    close(); toast(`Grade ${out.grade}; ${out.credits_earned} credits earned.${out.warning ? ` ${out.warning}` : ""}`, out.warning ? "warn" : ""); openStudent(ctx, sid);
  }), { subtitle: r.term });
}

async function openTranscript(tid) {
  let t;
  try { t = await api(`/api/transcripts/${tid}`); } catch (err) { toast(err.message, "bad"); return; }
  const doc = t.document;
  drawer("Transcript", h("div", { class: "stack-lg transcript" },
    h("p", { class: `notice ${t.valid ? "ok" : "bad"}` }, t.valid ? "Signature verified: this transcript is exactly as issued." : "This transcript does not match its signature."),
    h("div", {}, h("h3", {}, doc.institution), h("p", {}, `${doc.name}, ${doc.enrolment_no}`), h("p", { class: "muted" }, `${doc.programme}, admitted ${doc.admission_year}${doc.apaar_id ? `, APAAR ID ${doc.apaar_id}` : ""}`)),
    doc.terms.map((term) => h("section", { class: "stack" }, h("h4", {}, `${term.term}: SGPA ${term.sgpa?.toFixed(2)}, CGPA ${term.cgpa?.toFixed(2)}`),
      dataTable({ caption: term.term, rows: term.courses, columns: [
        { key: "code", label: "Code" }, { key: "title", label: "Course", title: true }, { key: "credits", label: "Credits", num: true },
        { key: "grade", label: "Grade" }, { key: "grade_point", label: "Grade point", num: true }] }))),
    h("p", {}, h("strong", {}, `${doc.credits_earned} credits earned, CGPA ${doc.cgpa?.toFixed(2)}`)),
    h("p", { class: "small muted" }, `${doc.scale}. Issued ${fmtDate(t.issued_at)} by ${t.issued_by}. SHA-256 `, hashText(t.sha256)),
    h("div", { class: "actions" }, h("button", { class: "btn", type: "button", onclick: () => window.print() }, "Print"))), { subtitle: `Transcript ${tid}` });
}

async function accessSummary(sid, code) {
  try {
    const doc = await api(`/api/students/${sid}/access-summary`, { method: "POST" });
    const a = h("a", { href: URL.createObjectURL(new Blob([JSON.stringify(doc, null, 2)], { type: "application/json" })), download: `data-summary-${code}.json` });
    document.body.append(a); a.click(); a.remove();
    toast("Data summary prepared and recorded in the ledger. Give it to the student, or to the parent of a child.");
  } catch (err) { toast(err.message, "bad"); }
}

// ------------------------------------------------ Students > Credits and ABC
export async function abcTab(ctx) {
  if (!seesStudents(ctx)) return notForRole();
  const a = await api("/api/abc");
  const exam = can(ctx, "EXAMINATIONS");
  return h("div", { class: "stack-lg" },
    h("section", { class: "panel stack" }, h("h2", {}, "Credits by programme"),
      h("p", { class: "muted" }, "Every credit a student earns rolls up to the programme and, once uploaded against the student's APAAR ID, to the Academic Bank of Credits."),
      a.programmes.length ? dataTable({ caption: "Credits by programme", rows: a.programmes, columns: [
        { key: "title", label: "Programme", title: true, render: (p) => titleCell(p.title, p.code) },
        { key: "students", label: "Enrolled students", num: true },
        { key: "earned", label: "Credits earned", num: true },
        { key: "in_abc", label: "In ABC", num: true },
        { key: "share", label: "Share in ABC", render: (p) => p.earned ? h("div", { class: "stack" }, meter((100 * p.in_abc) / p.earned), h("span", { class: "small" }, `${Math.round((100 * p.in_abc) / p.earned)}%`)) : "" }] })
        : empty("No student records yet.", "Credits appear here once students are added and graded.")),
    h("section", { class: "panel flush" },
      h("div", { class: "panel-head" }, h("div", {}, h("h2", {}, "Credits waiting to be sent"),
        h("p", {}, "Earned credits not yet in any batch. A batch leaves out students without an APAAR ID or without the consent the law requires, and says why."))),
      a.pending.length ? dataTable({ caption: "Credits waiting", rows: a.pending, columns: [
        { key: "term", label: "Term", title: true },
        { key: "n", label: "Course results", num: true },
        { key: "credits", label: "Credits", num: true },
        { key: "go", label: "", render: (r) => exam ? h("button", { class: "btn small", type: "button", onclick: async () => {
          try { const b = await api("/api/abc/batches", { method: "POST", body: { term: r.term } });
            toast(`Batch ${b.id} prepared with ${b.rows} results${b.excluded.length ? `; ${b.excluded.length} students left out` : ""}.`); ctx.reload(); }
          catch (err) { toast(err.message, "bad"); }
        } }, "Prepare a batch") : "" }] })
        : h("div", { style: { padding: "0 24px 24px" } }, empty("Nothing is waiting.", "Every earned credit is in a batch."))),
    h("section", { class: "panel flush" },
      h("div", { class: "panel-head" }, h("div", {}, h("h2", {}, "Batches"),
        h("p", {}, "Download a prepared batch, upload it on the ABC portal, then a second officer records the portal's reference. The file uses the console's columns; match them to the portal's current template before uploading."))),
      a.batches.length ? dataTable({ caption: "ABC batches", rows: a.batches, columns: [
        { key: "id", label: "Batch", title: true, render: (b) => titleCell(`Batch ${b.id}`, b.term) },
        { key: "rows", label: "Results", num: true },
        { key: "credits", label: "Credits", num: true },
        { key: "excluded", label: "Left out", render: (b) => b.excluded.length ? h("button", { class: "btn link", type: "button", onclick: () =>
          drawer(`Left out of batch ${b.id}`, h("ul", { class: "plain stack" }, b.excluded.map((e) => h("li", {}, h("strong", {}, e.student), h("p", { class: "small" }, e.reason)))),
            { subtitle: "Record the missing APAAR ID or consent, then prepare another batch for the term." }) }, `${b.excluded.length} students`)
          : h("span", { class: "muted" }, "None") },
        { key: "state", label: "State", render: (b) => b.state === "uploaded" ? h("span", {}, chip("ok", "Uploaded"), h("span", { class: "sub" }, `${b.portal_ref}, ${fmtDate(b.uploaded_at)}`))
          : h("div", { class: "actions nowrap" }, chip("seal", "Prepared"),
            exam ? h("a", { class: "btn small", href: `/api/abc-batch/${b.id}.csv`, download: `abc-batch-${b.id}.csv` }, "Download") : null,
            exam ? h("button", { class: "btn small", type: "button", onclick: () => uploadedDrawer(ctx, b) }, "Record the upload") : null) }] })
        : h("div", { style: { padding: "0 24px 24px" } }, empty("No batch yet.", "Prepare one from the credits waiting above."))));
}

export function uploadedDrawer(ctx, b) {
  const { close } = drawer(`Batch ${b.id} uploaded`, form([
    h("p", { class: "muted" }, `Prepared by ${b.prepared_by}. The officer who prepared a batch cannot confirm its upload.`),
    field("ABC portal reference", h("input", { name: "portal_ref", required: true, minlength: 3, maxlength: 80 }), "The reference the portal gave for this upload."),
  ], "Record the upload", async (fd) => {
    await api(`/api/abc/batches/${b.id}/uploaded`, { method: "POST", body: { portal_ref: fd.get("portal_ref") } });
    close(); toast("Recorded. These credits now count as in the Academic Bank of Credits."); ctx.reload();
  }), { subtitle: b.term });
}

// ------------------------------------------------ Compliance > Consent
export async function consentTab(ctx) {
  const law = h("section", { class: "panel stack" }, h("h2", {}, "What the law asks"),
    h("ul", { class: "stack", style: { paddingLeft: "20px" } },
      h("li", {}, "Consent is given against a notice that lists each purpose, in plain language, and can be withdrawn as easily as it was given. ", src("framework", "Digital Personal Data Protection Act, 2023, sections 5 and 6")),
      h("li", {}, "For anyone under 18, a parent's consent is needed, and the parent must be verified as an identifiable adult: from details already held, from details they provide, or by a DigiLocker token. ", src("framework", "DPDP Rules, 2025, rule 10")),
      h("li", {}, "The Fourth Schedule exempts an educational institution's tracking and behavioural monitoring of children for its educational activities or their safety. The console does not apply this exemption on its own: until the university's legal adviser says otherwise, it asks for a parent's consent for everything.")));
  if (!seesStudents(ctx)) return h("div", { class: "stack-lg" }, law, notForRole());
  const c = await api("/api/privacy/consent");
  const notice = c.notices[0];
  const attention = c.attention;
  return h("div", { class: "stack-lg" },
    h("section", { class: "panel stack" },
      h("div", { class: "row between" }, h("h2", {}, notice ? `Privacy notice, version ${notice.version}` : "No privacy notice yet"),
        can(ctx, "PRIVACY") ? h("button", { class: "btn", type: "button", onclick: () => noticeDrawer(ctx, c) }, notice ? "Publish a new version" : "Publish the notice") : null),
      notice ? [h("p", { class: "muted" }, `Published ${fmtDate(notice.published_at)} by ${notice.published_by}. Every consent names the notice it answered.`),
        h("details", {}, h("summary", {}, "Read the notice"), h("p", { class: "prose", style: { whiteSpace: "pre-line" } }, notice.text))]
        : h("p", { class: "notice warn" }, "Consent cannot be recorded until a notice is published. A draft is ready to review."),
      h("div", { class: "row wrap" }, Object.entries(c.purposes).map(([k, label]) => chip("", `${label}: ${c.counts[k]} students`)),
        c.withdrawn ? chip("warn", `${c.withdrawn} withdrawn`) : null)),
    law,
    h("section", { class: "panel flush" },
      h("div", { class: "panel-head" }, h("div", {}, h("h2", {}, "Students who need attention"),
        h("p", {}, "Under 18 without a parent's consent (nothing can be recorded), under 18 on a parent's consent, and students who turned 18 on a parent's consent.",
          c.attention_total > attention.length ? ` The first ${attention.length} of ${c.attention_total} are shown; Students, Student records, Under 18 lists them all.` : ""))),
      attention.length ? dataTable({ caption: "Students who need attention", rows: attention, onOpen: (s) => openStudent(ctx, s.id), columns: [
        { key: "enrolment_no", label: "Student", title: true, render: (s) => titleCell(s.enrolment_no, s.programme) },
        { key: "consent", label: "Consent", sort: (s) => (s.blocked ? 0 : s.ask_student ? 1 : 2), render: consentChip },
        { key: "semester", label: "Semester", num: true }] })
        : h("div", { style: { padding: "0 24px 24px" } }, empty("No student needs attention.", "Every enrolled student's consent is in order."))));
}

function noticeDrawer(ctx, c) {
  const next = c.notices.length ? `${(parseFloat(c.notices[0].version) || 1) + 1}.0` : "1.0";
  const { close } = drawer("Publish the privacy notice", form([
    h("p", { class: "notice" }, "This draft is written by the console. Have the Data Protection Officer and the legal adviser approve the wording before publishing."),
    field("Version", h("input", { name: "version", required: true, maxlength: 20, value: next })),
    field("Text", h("textarea", { name: "text", rows: 16, minlength: 200, maxlength: 20000, required: true }, c.notices[0]?.text || c.template),
      "Plain language, each purpose and the data it uses, how to withdraw, and how to complain to the Data Protection Board."),
  ], "Publish the notice", async (fd) => {
    await api("/api/privacy/notices", { method: "POST", body: { version: fd.get("version"), text: fd.get("text") } });
    close(); toast("Published. The ledger keeps its fingerprint."); ctx.reload();
  }), { subtitle: "DPDP Act, section 5" });
}

// ------------------------------------------------ Compliance > Retention
export async function retentionTab(ctx) {
  const r = await api("/api/retention");
  const priv = can(ctx, "PRIVACY");
  return h("div", { class: "stack-lg" },
    h("section", { class: "panel flush" },
      h("div", { class: "panel-head" }, h("div", {}, h("h2", {}, "Flagged for erasure"),
        h("p", {}, "Records whose retention period has ended. Erase them, or hold them with a reason such as an open dispute."))),
      r.flags.length ? dataTable({ caption: "Records flagged for erasure", rows: r.flags, columns: [
        { key: "label", label: "Record", title: true, render: (f) => titleCell(f.label, f.what) },
        { key: "due_on", label: "Due since", sort: (f) => f.due_on, render: (f) => fmtDate(f.due_on) },
        { key: "held", label: "State", render: (f) => f.held ? h("span", {}, chip("warn", "On hold"), h("span", { class: "sub" }, f.held))
          : h("span", {}, chip("bad", "Due"), h("span", { class: "sub" }, f.notice_sent_at ? `48h notice: ${fmtDate(f.notice_sent_at)}` : "48h Rule 8(3) notice pending")) },
        { key: "act", label: "", render: (f) => h("div", { class: "actions nowrap" },
          priv && !f.held && !f.notice_sent_at ? h("button", { class: "btn small", type: "button", onclick: async () => {
            try { await api(`/api/retention/${f.entity}/${f.id}/notice`, { method: "POST" }); toast("DPDP 48-hour pre-erasure notice recorded."); ctx.reload(); }
            catch (err) { toast(err.message, "bad"); }
          } }, "48h notice") : null,
          r.can_erase && !f.held ? h("button", { class: "btn small", type: "button", onclick: () => eraseDrawer(ctx, f) }, "Erase") : null,
          priv ? h("button", { class: "btn small", type: "button", onclick: () => holdDrawer(ctx, f) }, f.held ? "Release" : "Hold") : null) }] })
        : h("div", { style: { padding: "0 24px 24px" } }, empty("Nothing is past its retention period.", "Records appear here on the day their period ends."))),
    h("section", { class: "panel flush" },
      h("div", { class: "panel-head" }, h("div", {}, h("h2", {}, "Retention schedule"),
        h("p", {}, "How long each kind of record is kept and what happens after. The two time-limited rows are the console's proposal; confirm them with the Data Protection Officer."))),
      dataTable({ caption: "Retention schedule", rows: r.schedules, columns: [
        { key: "category", label: "Records", title: true },
        { key: "keep", label: "Kept for" },
        { key: "action", label: "Then", render: (x) => h("span", {}, x.action, h("span", { class: "sub" }, x.basis)) }] })));
}

function eraseDrawer(ctx, f) {
  const { close } = drawer(`Erase: ${f.label}`, form([
    h("p", {}, f.entity === "student" ? "The email, phone and parent or guardian details are erased. The academic record, grades and transcripts are preserved under UGC_DEGREE_RECORD_EXEMPTION, because degrees must stay verifiable."
      : "The enquirer's details are erased. The enquiry is still counted for outreach returns."),
    h("p", { class: "notice warn" }, f.notice_sent_at ? `DPDP Rule 8(3) 48-hour notice recorded (${fmtDate(f.notice_sent_at)}). Erasure cannot be undone.`
      : "DPDP Rules 2025 Rule 8(3) recommends recording a 48-hour prior notice before erasing contact details. The ledger records which fields were erased, not their contents."),
  ], "Erase now", async () => {
    await api(`/api/retention/${f.entity}/${f.id}/erase`, { method: "POST" });
    close(); toast("Erased and recorded in the ledger."); ctx.reload();
  }), { subtitle: f.what });
}

function holdDrawer(ctx, f) {
  if (f.held) {
    api(`/api/retention/${f.entity}/${f.id}/hold`, { method: "POST", body: { reason: null } })
      .then(() => { toast("Hold released."); ctx.reload(); }).catch((err) => toast(err.message, "bad"));
    return;
  }
  const { close } = drawer(`Hold: ${f.label}`, form([
    field("Reason", h("input", { name: "reason", required: true, maxlength: 300 }), "For example, an open grievance, a dispute or a legal claim."),
  ], "Hold the record", async (fd) => {
    await api(`/api/retention/${f.entity}/${f.id}/hold`, { method: "POST", body: { reason: fd.get("reason") } });
    close(); toast("On hold. The ledger records why."); ctx.reload();
  }), { subtitle: f.what });
}


function importStudents(ctx) {
  const input = h("input", { type: "file", name: "file", accept: ".xlsx,.csv", required: true });
  const preview = h("div", { class: "stack" });
  let file = null;
  const send = async (commit) => {
    const fd = new FormData(); fd.append("file", file);
    return api(`/api/students/import${commit ? "?commit=1" : ""}`, { method: "POST", form: fd });
  };
  input.addEventListener("change", async () => {
    file = input.files[0];
    if (!file) return;
    preview.replaceChildren(h("p", { class: "muted" }, "Checking the file…"));
    try {
      const p = await send(false);
      const sm = p.summary;
      preview.replaceChildren(
        h("p", {}, `${sm.rows} rows: ${sm.ready} ready, ${sm.duplicates} already in the console or repeated, ${sm.invalid} with problems.`,
          sm.minors ? ` ${sm.minors} of the ready students are under 18.` : ""),
        dataTable({ caption: "Import preview", rows: p.rows, columns: [
          { key: "line", label: "Row", num: true },
          { key: "enrolment_no", label: "Student", title: true, render: (r) => titleCell(r.enrolment_no || "(blank)", r.name) },
          { key: "programme_code", label: "Programme" },
          { key: "state", label: "Result", render: (r) => r.problems.length ? chip("bad", r.problems.join("; ")) : r.duplicate ? chip("warn", r.duplicate) : chip("ok", r.minor ? "Ready (under 18)" : "Ready") }] }),
        sm.ready ? h("button", { class: "btn primary", type: "button", onclick: async (e) => {
          e.target.disabled = true;
          try { const r = await send(true); toast(`${r.added} students added. ${r.next}`); ctx.reload(); document.querySelector(".drawer .icon-btn")?.click(); }
          catch (err) { toast(err.message, "bad"); e.target.disabled = false; }
        } }, `Add the ${sm.ready} ready students`) : null);
    } catch (err) { preview.replaceChildren(h("p", { class: "error-text" }, err.message)); }
  });
  drawer("Import students", h("div", { class: "stack-lg" },
    h("p", {}, "Use the template's columns. Rows are checked first: nothing is added until you confirm, and rows with problems or duplicates are left out."),
    h("a", { class: "btn small", href: "/api/students/import-template", download: "students-template.csv" }, "Download the template"),
    field("Excel or CSV file", input), preview), { subtitle: "Admissions and student progression" });
}
