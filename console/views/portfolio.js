// The ten-minute walkthrough for a search committee. Five stages, each pointing at live screens; every
// number in the script is read from the records when the walkthrough starts, so it never goes stale.
import { cycle, dataOwner } from "../inst.js";
import { api, h, icon, pageHead } from "../ui.js";

const KEY = "bu.guide";
const read = () => { try { return JSON.parse(sessionStorage.getItem(KEY) || "null"); } catch { return null; } };
const write = (v) => { try { v ? sessionStorage.setItem(KEY, JSON.stringify(v)) : sessionStorage.removeItem(KEY); } catch { /* private mode: the guide still works for this page */ } };
const pct = (x) => (x === null || x === undefined ? "–" : `${x}%`);

function script(f) {
  const g = f.crosswalk.grants && Object.keys(f.crosswalk.grants)[0];
  const top = f.projection.top[0];
  const nirf = f.projection.nirf[0];
  return [
    { time: "0:00–2:00", title: "The command view and early warnings",
      why: "What needs the CAIO today, before it becomes a crisis.",
      stops: [
        { route: "#/inbox", say: `The inbox lists what waits for this officer in date order. Below it, ${f.warnings.total} early warnings are computed from the records right now (${f.warnings.high} high)${f.warnings.first ? `, led by "${f.warnings.first}"` : ""}. Each names the rule that raised it.` },
        { route: "#/", say: `The council pulse: ${f.pulse.next ? `${f.pulse.next.body} sits in ${f.pulse.next.days} days, quorum ${f.pulse.next.quorum} of ${f.pulse.next.members}` : "no sitting is scheduled"}; ${f.pulse.atr_closed} of ${f.pulse.atr_total} action-taken reports closed. Press Ask in the top bar and type "students per teacher": the answer lists the records it used.` },
      ] },
    { time: "2:00–4:00", title: "Councils: quorum, minutes and the two-key gazette",
      why: "Statutory business carried from notice to gazette, with nothing done by one person alone.",
      stops: [
        f.gazetted ? { route: `#/councils/sitting/${f.gazetted.id}`, say: `${f.gazetted.name}, sitting ${f.gazetted.number}: attendance certified against the quorum rule, resolutions with mover and seconder, and the minutes signed by the Registrar and the Chair. The second signature gazetted them.` } : null,
        f.held ? { route: `#/councils/sitting/${f.held.id}`, say: "A sitting that has met but has no minutes yet. Draft the minutes: the copilot writes them from the attendance, resolutions and the secretary's notes, and nothing is recorded until an officer approves. The ledger names who approved it and who drafted it." } : null,
        { route: "#/councils/agenda", say: "Departments propose agenda items; the Registrar places them on a sitting or returns them with a reason. Each step is in the ledger." },
      ].filter(Boolean) },
    { time: "4:00–6:00", title: "The academic spine under NEP 2020",
      why: "Credit structures checked against the UGC framework, not typed into a report.",
      stops: [
        { route: "#/academics/credits", say: `Each programme's credits against the 40, 80, 120 and 160 credit exits and the category minimums. ${Object.entries(f.credits).map(([k, v]) => `${v} ${k}`).join(", ") || "No structure is entered yet"}.` },
        { route: "#/academics/iks", say: "Indian Knowledge Systems: every structure is checked for at least 5% of its credits." },
      ] },
    { time: "6:00–8:00", title: "Accreditation from real NAAC data",
      why: `The ${cycle()} evidence of ${dataOwner()}, checked by the console.`,
      stops: [
        { route: "#/quality/crosswalk", say: `${f.crosswalk.figures} figures feed ${f.crosswalk.uses} fields of NAAC, NIRF, NBA and AISHE. ${f.crosswalk.agree} of ${f.crosswalk.checks} NAAC metrics recompute from the figures to their ${cycle()} values.${g ? ` For ${g}, the data template totals ₹${f.crosswalk.grants_template[g][0]} lakh of non-government grants while DVV accepted ₹${f.crosswalk.grants[g]} lakh: the console shows both.` : ""}` },
        { route: "#/quality/aqar", say: `The AQAR assembles itself: ${pct(f.aqar.complete_pct)} of ${f.aqar.items} items in the 2023-24 rehearsal have a value, a source and evidence from the ${f.corpus.toLocaleString("en-IN")}-file evidence folder; the rest are marked.` },
        { route: "#/quality/projection", say: `A projection, not a promise: CGPA ${f.projection.cgpa ?? "–"} (band ${f.projection.band ?? "–"}) under the ${cycle()} method, with every input shown.${nirf?.gain ? ` The single biggest NIRF move: ${nirf.action.toLowerCase()}.` : ""}${top ? ` For NAAC: raise ${top.metric}.` : ""}` },
      ] },
    { time: "8:00–10:00", title: "Trust: the signed ledger",
      why: "Anyone, including an auditor, can prove nothing was quietly changed.",
      stops: [
        { route: "#/records/ledger", say: `Run both checks: the server verifies ${f.ledger.entries} signatures; this browser recomputes every hash. Open any entry and verify its Merkle inclusion: the proof climbs to the root one level at a time.` },
        { route: "#/councils/report", say: "The monthly governance report: compiled from the records, summarised with the copilot, signed by the Registrar or the Chair, and fixed by its SHA-256." },
      ] },
  ];
}

// The executive tour: five stops on live screens for the leadership, every number read when the tour starts.
function execScript(e) {
  const docs = e.bodies.filter((b) => b.from_documents);
  const fmtv = (c, unit) => c.value === null || c.value === undefined ? "not yet calculable (inputs missing)" : `${c.value}${unit === "%" ? "%" : ""}`;
  const pa = (k) => e.programmes.find((p) => p.short === k);
  const paLine = (p) => p ? `${p.name} for ${p.unit}: ${p.met} of ${p.items} met, ${p.started} started${p.score !== null ? `, ${p.score} self-assessed marks of ${p.total}` : ""}` : "";
  return [
    { time: "Governance", title: "Statutory bodies, from the signed minutes",
      stops: [{ route: "#/councils/bodies", say: docs.length
        ? `${docs.map((b) => `${b.name} (${b.sittings} sittings, latest ${b.latest})`).join("; ")}: read from ${e.real?.institution || "the institution"}'s signed documents. Open a body to see who each document names at each sitting, with the file and pages.`
        : "These councils are demonstration records. The Registrar loads the institution's real-data pack under System, Data health; then this screen shows the signed minutes." }] },
    { time: "Curriculum", title: "Metric 1.1.3, school by school",
      stops: [{ route: "#/quality/naac?open=NAAC-HS:1.1.3", say: e.rows_113.rows
        ? `${e.rows_113.rows} rows, ${e.rows_113.distinct} distinct courses, from ${e.rows_113.schools} schools${e.rows_113.flagged ? `; ${e.rows_113.flagged} rows flagged for a problem` : ", none flagged"}. Every row keeps the file it came from.`
        : "No 1.1.3 compilation workbook is imported in this data folder yet. Import the six-school workbook here: it is checked, row by row, before anything is stored." }] },
    { time: "Audit", title: "Calculations a validator can follow",
      stops: [
        { route: "#/quality/naac?open=NAAC-HS:2.6.2", say: `2.6.2 pass percentage: ${fmtv(e.calc["2.6.2"], "%")} from the Controller of Examinations' figures${e.calc["2.6.2"].submitted ? `, against ${e.calc["2.6.2"].submitted} submitted in ${cycle()}. The audit panel shows every year's division and why the two differ` : ""}.` },
        { route: "#/quality/naac?open=NAAC-HS:3.4.5", say: `3.4.5 papers per teacher: ${fmtv(e.calc["3.4.5"])}. The certificate's papers by calendar year and the average number of teachers are the inputs; the drawer shows both and the certificate.` }] },
    { time: "Languages", title: "English, ગુજરાતી, हिन्दी",
      stops: [{ route: "#/account", say: "The language switch is in the top bar on a computer and here on a phone. The menu, titles, tabs and page purposes change; records, figures and statutory text stay as they were written." }] },
    { time: "Programmes", title: "NBA and NABH self-assessment",
      stops: [
        { route: "#/quality/nba", say: `${paLine(pa("NBA"))}. Criteria and marks are NBA's own; each status and score is entered by the Quality office and kept in the ledger.` },
        { route: "#/quality/nabh", say: `${paLine(pa("NABH"))}. Each chapter carries a status and a note.` }] },
  ];
}

export async function startExecutiveTour() {
  const e = await api("/api/executive-tour");
  write({ kind: "exec", stage: 0, stop: 0, facts: e });
  const r = execScript(e)[0].stops[0].route;
  if (location.hash === r) renderGuide(); else location.hash = r;
}

async function facts() {
  return api("/api/portfolio");
}

export async function portfolioView(ctx) {
  const f = await facts();
  const stages = script(f);
  const start = (i) => { write({ stage: i, stop: 0, facts: f }); location.hash = stages[i].stops[0].route; };
  return h("div", { class: "page" },
    pageHead("Ten-minute walkthrough", "For a search committee: five stages, each on live screens. Every number below is read from the records now.",
      h("button", { class: "btn primary", type: "button", onclick: () => start(0) }, icon("play", 18), "Start the walkthrough"),
      h("button", { class: "btn", type: "button", onclick: () => startExecutiveTour() }, "Executive tour")),
    h("p", { class: "notice" }, f.ai.active ? `The copilot drafts with ${f.ai.model}; every draft waits for an officer.`
      : "AI is off: the copilot drafts with the console's templates, which is how the console must work on an air-gapped campus. Switching Claude on changes the drafter, not the rules."),
    h("ol", { class: "stages" }, stages.map((st, i) => h("li", { class: "panel stage" },
      h("span", { class: "time" }, st.time),
      h("div", { class: "stack" },
        h("div", { class: "row between" }, h("h2", {}, st.title), h("button", { class: "btn small", type: "button", onclick: () => start(i) }, "Start here")),
        h("p", { class: "muted" }, st.why),
        h("ol", { class: "stack", style: { paddingLeft: "20px", margin: 0 } }, st.stops.map((s) => h("li", {}, s.say))))))));
}

// The small guide that follows the presenter from screen to screen.
export function renderGuide(onEnd) {
  document.querySelector(".guide")?.remove();
  const g = read();
  if (!g) return;
  const stages = (g.kind === "exec" ? execScript : script)(g.facts);
  const st = stages[g.stage];
  if (!st) { write(null); return; }
  const stop = st.stops[g.stop];
  const last = g.stage === stages.length - 1 && g.stop === st.stops.length - 1;
  const go = (stage, s) => { write({ ...g, stage, stop: s }); const r = stages[stage].stops[s].route; if (location.hash === r) renderGuide(onEnd); else location.hash = r; };
  const next = () => (g.stop + 1 < st.stops.length ? go(g.stage, g.stop + 1) : go(g.stage + 1, 0));
  const prev = () => (g.stop > 0 ? go(g.stage, g.stop - 1) : g.stage > 0 ? go(g.stage - 1, stages[g.stage - 1].stops.length - 1) : null);
  const end = () => { write(null); document.querySelector(".guide")?.remove(); onEnd?.(); };
  document.body.append(h("aside", { class: "guide", "aria-label": g.kind === "exec" ? "Executive tour" : "Walkthrough guide", role: "complementary" },
    h("div", { class: "row between" }, h("strong", {}, `Stage ${g.stage + 1} of ${stages.length}: ${st.title}`), h("span", { class: "small muted" }, st.time)),
    h("p", {}, stop.say),
    h("div", { class: "actions" },
      h("button", { class: "btn small", type: "button", disabled: g.stage === 0 && g.stop === 0, onclick: prev }, "Back"),
      last ? h("button", { class: "btn small primary", type: "button", onclick: end }, "Finish")
        : h("button", { class: "btn small primary", type: "button", onclick: next }, g.stop + 1 < st.stops.length ? "Next screen" : "Next stage"),
      h("button", { class: "btn small", type: "button", onclick: end }, "Close the guide"))));
}
