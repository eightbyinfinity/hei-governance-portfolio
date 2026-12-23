// Examinations (14.0, stage 3): the examination loop as one workbench. Left, every examination of the year in the
// ribbon, by programme and term, each with where it stands. Right, the picked examination: its stages with who took
// each and when; its papers, scheduled per course with the clash check; who may sit it and why anyone may not, with
// condonation by a second officer; and, once declared, the result and what it wrote to NAAC 2.5.1 and 2.6.2.
// Each action is the next step of the loop, offered only when it is due and to whoever may take it.
import { api, drawer, empty, field, fmtDate, form, h, icon, select, toast } from "../ui.js";
import { columns, inspectorPane, kv, queuePane, strip, workbench } from "../kit.js";

const STATE = { scheduled: ["Opened", ""], eligibility: ["Eligibility published", "seal"], marks_entered: ["Marks confirmed", "warn"],
  verified: ["Verified", "seal"], declared: ["Declared", "ok"] };
const SHORT = { scheduled: "Opened", eligibility: "Eligibility", marks_entered: "Marks confirmed", verified: "Verified by a second officer", declared: "Declared" };
const WRITERS = ["coe", "registrar", "caio"], CONDONERS = ["dean", "registrar", "caio", "chair"];
const chip = (state) => h("span", { class: `chip ${STATE[state]?.[1] || ""}` }, STATE[state]?.[0] || state);

export async function examsPage(ctx) {
  const L = ctx.lens;
  const q = new URLSearchParams({ ...(L.year ? { year: L.year } : {}), ...(L.semester && L.semester !== "year" ? { semester: L.semester } : {}), ...(ctx.scope ? { school: ctx.scope } : {}) });
  const [{ items }, all] = await Promise.all([api(`/api/examinations?${q}`), api("/api/examinations")]);
  const writer = WRITERS.includes(ctx.user.role);
  const byYear = {};
  all.items.forEach((e) => { byYear[e.academic_year] = byYear[e.academic_year] || []; byYear[e.academic_year].push(e); });
  const declared = items.filter((e) => e.state === "declared");
  const avg = (xs) => (xs.length ? Math.round((10 * xs.reduce((n, x) => n + x, 0)) / xs.length) / 10 : null);

  const queue = queuePane({
    title: "Examinations", items, key: (e) => e.id, searchLabel: "Search programme or term",
    note: `${L.year || "Every year"}${L.semester && L.semester !== "year" ? `, ${L.semester} semester` : ""}${ctx.scope ? `, ${ctx.facultyName(ctx.scope)}` : ""}`,
    text: (e) => `${e.programme} ${e.term} ${e.state}`,
    filters: [{ id: "state", label: "Stages", options: Object.entries(STATE).map(([k, v]) => [k, v[0]]), test: (e, v) => e.state === v },
      ...(!ctx.scope ? [{ id: "school", label: "Schools", options: ctx.faculties.map((f) => [f.code, f.name]), test: (e, v) => e.school === v }] : [])],
    sort: [{ id: "date", label: "Last paper, latest first", by: (a, b) => String(b.last_exam_on).localeCompare(String(a.last_exam_on)) },
      { id: "prog", label: "Programme, A to Z", by: (a, b) => a.programme.localeCompare(b.programme) }],
    row: (e) => ({
      meta: [chip(e.state), h("span", {}, e.term), e.final_year ? h("span", { class: "chip" }, "Final year") : null].filter(Boolean),
      title: e.programme,
      aside: e.state === "declared" ? `${e.result_days} days` : e.last_exam_on ? fmtDate(e.last_exam_on) : null,
      sub: e.state === "declared" ? `${e.passed} of ${e.appeared} passed (${e.pass_pct}%)` : e.eligible || e.held_back ? `${e.eligible} papers eligible, ${e.held_back} held back` : "Eligibility not yet published",
      tone: e.held_back && e.state === "eligibility" ? "warn" : "",
    }),
    onPick: async (e) => {
      if (!e) { bench.show(overview()); return; }
      bench.show(inspectorPane({ title: e.programme, sub: "Opening…" }));
      bench.show(await examPane(ctx, e.id));
    },
    action: writer ? h("button", { class: "btn primary small", type: "button", onclick: () => openExamDrawer(ctx) }, icon("plus", 16), "Open an examination") : null,
    empty: h("div", { class: "wb-none" }, h("p", {}, `No examination is recorded for ${L.year || "this year"}.`),
      Object.keys(byYear).length ? h("div", { class: "row" }, Object.keys(byYear).sort().reverse().slice(0, 5).map((y) =>
        h("button", { class: "btn small", type: "button", onclick: () => ctx.setYear(y) }, `${y} (${byYear[y].length})`))) : null),
  });

  function overview() {
    const years = Object.keys(byYear).sort();
    const daysBy = years.map((y) => ({ label: y, value: avg(byYear[y].filter((e) => e.state === "declared").map((e) => e.result_days)) || 0 }));
    const passBy = years.map((y) => ({ label: y, value: avg(byYear[y].filter((e) => e.state === "declared" && e.pass_pct !== null).map((e) => e.pass_pct)) || 0 }));
    return inspectorPane({
      title: "The examination loop", sub: "Papers scheduled without clashes, eligibility from attendance and consent, marks verified by a second officer, results declared; NAAC 2.5.1 and 2.6.2 follow.",
      tabs: [{ id: "o", label: "Overview", render: () => h("div", { class: "stack-lg" },
        strip([
          { label: "Examinations", value: String(items.length), meta: `${declared.length} declared` },
          { label: "Days to result", value: avg(declared.map((e) => e.result_days)) ?? "None yet", meta: "Average of declared, NAAC 2.5.1" },
          { label: "Pass percentage", value: declared.length ? `${avg(declared.map((e) => e.pass_pct || 0))}%` : "None yet", meta: "Average of declared" },
          { label: "Papers held back", value: String(items.reduce((n, e) => n + (e.held_back || 0), 0)), meta: "Attendance or consent" },
        ]),
        years.length ? h("div", { class: "wb-grid2" },
          h("div", { class: "wb-section" }, h("h3", {}, "Average days from last paper to result"), columns(daysBy, { highlight: L.year, label: "Days to result by year" })),
          h("div", { class: "wb-section" }, h("h3", {}, "Average pass percentage"), columns(passBy, { highlight: L.year, label: "Pass percentage by year", format: (x) => `${x}%` }))) : null,
        h("div", { class: "wb-section" }, h("h3", {}, "How an examination moves"),
          h("ol", { class: "plain-list" },
            h("li", {}, "The examinations office opens it and schedules each course's paper; a student cannot sit two papers at once and a room holds one paper a session."),
            h("li", {}, "Eligibility is published from the registers: at least 75% attendance and the student's academic consent (a parent's, verified, under 18)."),
            h("li", {}, "A shortfall may be condoned with a reason, asked by one officer and granted by another; consent is never condoned."),
            h("li", {}, "Marks are confirmed, then verified by a second officer; only then is the result declared."),
            h("li", {}, "The declaration writes NAAC 2.5.1 and, for final-year examinations, 2.6.2, and prepares the Academic Bank of Credits batch.")))) }],
    });
  }
  const bench = workbench(queue, overview());
  if (Number(ctx.query.open)) setTimeout(() => queue.pick(Number(ctx.query.open)), 0);
  return bench.el;
}

async function act(ctx, url, body, ok) {
  try { await api(url, { method: "POST", body: body || {} }); toast(ok); ctx.reload(); return true; }
  catch (err) { toast(err.message, "bad"); return false; }
}

export async function examPane(ctx, id) {
  const e = await api(`/api/examinations/${id}`);
  const role = ctx.user.role, me = ctx.user.login;
  const writer = WRITERS.includes(role);
  const unscheduled = e.courses.filter((c) => !c.paper).length;
  const next = {
    scheduled: writer ? (unscheduled ? h("button", { class: "btn primary small", type: "button", onclick: () => scheduleDrawer(ctx, e) }, "Schedule the papers")
      : h("button", { class: "btn primary small", type: "button", onclick: () => act(ctx, `/api/examinations/${id}/eligibility`, null, "Eligibility published.") }, "Publish eligibility")) : null,
    eligibility: writer ? h("button", { class: "btn primary small", type: "button", onclick: () => act(ctx, `/api/examinations/${id}/marks`, null, "Marks confirmed. A second officer verifies them.") }, "Confirm the marks") : null,
    marks_entered: writer && e.marks_by !== me ? h("button", { class: "btn primary small", type: "button", onclick: () => act(ctx, `/api/examinations/${id}/verify`, null, "Verified.") }, "Verify the marks") : null,
    verified: writer ? h("button", { class: "btn primary small", type: "button", onclick: () => declareDrawer(ctx, e) }, "Declare the result") : null,
  }[e.state];
  const waiting = { marks_entered: e.marks_by === me ? "Waiting for a second officer to verify the marks you confirmed." : null }[e.state];
  return inspectorPane({
    title: e.programme, sub: `${e.term}${e.final_year ? ", final year" : ""}. Last paper ${fmtDate(e.last_exam_on)}.`,
    chips: [chip(e.state), e.source_id === "DEMO-V6" ? h("span", { class: "chip warn" }, "Demo") : null].filter(Boolean),
    actions: [next, writer && e.state === "scheduled" && !unscheduled ? h("button", { class: "btn small", type: "button", onclick: () => scheduleDrawer(ctx, e) }, "Change the schedule") : null].filter(Boolean),
    tabs: [
      { id: "s", label: "Stages", render: () => h("div", { class: "stack-lg" },
        waiting ? h("p", { class: "notice warn" }, waiting) : null,
        h("ol", { class: "phases" }, e.stages.map((s, i) => {
          const now = !s.done && (i === 0 || e.stages[i - 1].done);
          return h("li", { class: s.done ? "done" : now ? "now" : "" }, h("span", { class: "dot", "aria-hidden": "true" }, s.done ? icon("check", 12) : null),
            h("span", { class: "ph-label" }, SHORT[s.key] || s.label), h("span", { class: "ph-when" }, s.at ? fmtDate(s.at) : now ? "Next" : ""),
            s.by ? h("span", { class: "ph-took" }, s.by) : null);
        })),
        kv([["Programme", e.programme], ["Term", e.term], ["School", ctx.facultyName(e.school)], ["Final-year examination", e.final_year ? "Yes, counts for NAAC 2.6.2" : "No"],
          ["Papers", `${e.courses.length - unscheduled} of ${e.courses.length} scheduled`], ["Eligibility list", e.eligibility_sha256 ? `${e.eligible} eligible, ${e.held_back} held back; fingerprint ${e.eligibility_sha256.slice(0, 12)}…` : null]])) },
      { id: "p", label: `Papers (${e.courses.length})`, render: () => h("div", { class: "stack" },
        h("table", { class: "table compact" }, h("thead", {}, h("tr", {}, h("th", { scope: "col" }, "Course"), h("th", { scope: "col", class: "num" }, "Candidates"), h("th", { scope: "col" }, "Date"), h("th", { scope: "col" }, "Session"), h("th", { scope: "col" }, "Room"))),
          h("tbody", {}, e.courses.map((c) => h("tr", {}, h("th", { scope: "row" }, `${c.code} `, h("span", { class: "sub" }, c.title)), h("td", { class: "num" }, String(c.candidates)),
            h("td", {}, c.paper ? fmtDate(c.paper.held_on) : h("span", { class: "muted" }, "Not set")), h("td", {}, c.paper?.session || ""), h("td", {}, c.paper?.room || ""))))),
        writer && e.state === "scheduled" ? h("button", { class: "btn small", type: "button", onclick: () => scheduleDrawer(ctx, e) }, unscheduled ? "Schedule the papers" : "Change the schedule") : null) },
      { id: "e", label: `Held back (${e.held_back})`, render: () => h("div", { class: "stack-lg" },
        e.held_back_rows.length ? h("table", { class: "table compact" }, h("thead", {}, h("tr", {}, h("th", { scope: "col" }, "Student"), h("th", { scope: "col" }, "Course"),
          h("th", { scope: "col", class: "num" }, "Attendance"), h("th", { scope: "col" }, "Why"), h("th", { scope: "col" }, ""))),
          h("tbody", {}, e.held_back_rows.map((r) => {
            const asked = e.condonations.find((k) => k.registration_id === r.registration_id);
            const attendance = /attendance/i.test(r.reason || "");
            return h("tr", {}, h("th", { scope: "row" }, r.enrolment_no), h("td", {}, r.course), h("td", { class: "num" }, r.attendance_pct === null ? "" : `${r.attendance_pct}%`),
              h("td", { class: "wrap" }, r.reason), h("td", {}, asked ? h("span", { class: "chip" }, `Condonation ${asked.state}`)
                : attendance && e.state === "eligibility" && (WRITERS.includes(ctx.user.role) || CONDONERS.includes(ctx.user.role))
                  ? h("button", { class: "btn small", type: "button", onclick: () => condoneDrawer(ctx, e, r) }, "Ask to condone") : ""));
          }))) : empty(e.eligibility_sha256 ? "Nobody is held back." : "Eligibility is not published yet."),
        e.condonations.length ? h("div", { class: "wb-section" }, h("h3", {}, "Condonations"),
          h("ul", { class: "plain-list" }, e.condonations.map((k) => h("li", {}, h("strong", {}, `${k.enrolment_no}, ${k.course}: ${k.state}. `), k.reason, ` Asked by ${k.requested_by}`,
            k.decided_by ? `, decided by ${k.decided_by}.` : ".",
            k.state === "requested" && CONDONERS.includes(ctx.user.role) && k.requested_by !== ctx.user.login && e.state === "eligibility"
              ? h("span", { class: "row" }, h("button", { class: "btn small", type: "button", onclick: () => act(ctx, `/api/condonations/${k.id}/decide`, { decision: "granted" }, "Condoned. The paper is eligible.") }, "Grant"),
                h("button", { class: "btn small", type: "button", onclick: () => act(ctx, `/api/condonations/${k.id}/decide`, { decision: "refused" }, "Refused.") }, "Refuse")) : null)))) : null) },
      { id: "r", label: "Result", render: () => e.state === "declared" ? h("div", { class: "stack-lg" },
        strip([{ label: "Days to result", value: String(e.result_days), meta: `${fmtDate(e.last_exam_on)} to ${fmtDate(e.declared_on)}` },
          { label: "Passed", value: `${e.passed} of ${e.appeared}`, meta: `${e.pass_pct}%` }]),
        h("div", { class: "wb-section" }, h("h3", {}, "What the result wrote"),
          e.credits.length ? h("ul", { class: "plain-list" }, e.credits.map((c) => h("li", {}, h("a", { href: ctx.href("quality/naac", { open: c.metric_id }) }, c.metric_id.replace("NAAC-HS:", "NAAC ")), ` ${c.year}: ${c.summary}`)))
            : h("p", { class: "muted" }, "Nothing was credited.")),
        e.abc_batch_id ? h("p", {}, "Credits prepared for the Academic Bank of Credits in ", h("a", { href: ctx.href("students/abc") }, `batch ${e.abc_batch_id}`), ".") : null)
        : h("p", { class: "muted" }, "The result is declared after a second officer verifies the marks.") },
    ],
  });
}

function scheduleDrawer(ctx, e) {
  const rows = e.courses.map((c, i) => h("div", { class: "field-row wrap3" },
    h("div", {}, h("strong", {}, c.code), h("p", { class: "small muted" }, `${c.title}, ${c.candidates} candidates`)),
    field("Date", h("input", { type: "date", name: `d${i}`, required: true, value: c.paper?.held_on || null })),
    field("Session", select(`s${i}`, [["morning", "Morning"], ["afternoon", "Afternoon"]], c.paper?.session || "morning")),
    field("Room", h("input", { name: `r${i}`, maxlength: 40, value: c.paper?.room || null, placeholder: "Optional" }))));
  const { close } = drawer("Schedule the papers", form([h("p", { class: "small muted" }, "The schedule is refused if a student would sit two papers in one session, or two papers would share a room."), ...rows],
    "Save the schedule", async (fd) => {
      const papers = e.courses.map((c, i) => ({ course_id: c.id, held_on: fd.get(`d${i}`), session: fd.get(`s${i}`), room: fd.get(`r${i}`) || null }));
      await api(`/api/examinations/${e.id}/papers`, { method: "POST", body: { papers } });
      close(); toast("Scheduled. The last paper starts the result clock for NAAC 2.5.1."); ctx.reload();
    }), { subtitle: `${e.programme}, ${e.term}`, wide: true });
}

function condoneDrawer(ctx, e, r) {
  const { close } = drawer(`Ask to condone ${r.enrolment_no}`, form([
    h("p", {}, `${r.course}: attendance ${r.attendance_pct}%. A second officer decides; the decision is in the ledger.`),
    field("Reason", h("textarea", { name: "reason", required: true, minlength: 10, maxlength: 500, rows: 3 }), "Medical, sports, official duty: say what the record shows."),
  ], "Ask for condonation", async (fd) => {
    await api(`/api/examinations/${e.id}/condonations`, { method: "POST", body: { registration_id: r.registration_id, reason: fd.get("reason") } });
    close(); toast("Asked. A second officer grants or refuses it."); ctx.reload();
  }), { subtitle: e.programme });
}

function declareDrawer(ctx, e) {
  const { close } = drawer("Declare the result", form([
    h("p", {}, `The last paper was on ${fmtDate(e.last_exam_on)}. Days to result count from then.`),
    field("Declared on", h("input", { type: "date", name: "on", required: true, value: new Date().toISOString().slice(0, 10), min: e.last_exam_on })),
  ], "Declare", async (fd) => {
    const d = await api(`/api/examinations/${e.id}/declare`, { method: "POST", body: { declared_on: fd.get("on") } });
    close(); toast(`Declared: ${d.passed} of ${d.appeared} passed, ${d.result_days} days. NAAC 2.5.1${d.final_year ? " and 2.6.2" : ""} updated.`); ctx.reload();
  }), { subtitle: e.programme });
}

async function openExamDrawer(ctx) {
  const cur = await api("/api/curriculum");
  const progs = cur.programmes.filter((p) => !ctx.scope || p.faculty === ctx.scope).map((p) => [String(p.id), p.title]);
  const y = ctx.lens.year || "", sem = ctx.lens.semester && ctx.lens.semester !== "year" ? ctx.lens.semester : "odd";
  const { close } = drawer("Open an examination", form([
    field("Programme", select("programme_id", progs, progs[0]?.[0])),
    h("div", { class: "cols" }, field("Term", h("input", { name: "term", required: true, value: y ? `${y} ${sem}` : "", placeholder: "2026-27 odd", pattern: "\\d{4}-\\d{2} (odd|even)" })),
      field("Last paper on", h("input", { type: "date", name: "last", required: true }), "Replaced by the last scheduled paper once every paper has a date.")),
    h("label", { class: "check" }, h("input", { type: "checkbox", name: "final" }), " A final-year examination (counts for NAAC 2.6.2)"),
  ], "Open the examination", async (fd) => {
    const r = await api("/api/examinations", { method: "POST", body: { programme_id: Number(fd.get("programme_id")), term: fd.get("term"), last_exam_on: fd.get("last"), final_year: !!fd.get("final") } });
    close(); toast("Opened. Schedule its papers next."); location.hash = ctx.href("students/examinations", { open: r.id });
  }), { subtitle: "Examinations office" });
}
