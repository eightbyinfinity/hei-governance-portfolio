// Assign a task (12.18): one screen. Who does it, what it is and when it is due decide a task; the academic year,
// the semester and the school say which term's work it is, so it is counted with that term and that faculty.
// The right-hand side shows, as the officer fills the form, how the work will travel up its reporting line and where
// it will be counted. Ctrl+Enter assigns; the confirmation offers Undo for ten seconds, which withdraws the task
// (the ledger keeps both entries).
import { api, field, h, icon, pageHead, toast } from "../ui.js";
import { t as tr } from "../i18n.js";
import { openAssign } from "./assign.js";

const plusDays = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return d.toISOString().slice(0, 10); };
const LINKS = [["", "Nothing else"], ["resolution", "A council resolution"], ["atr", "An action-taken report"], ["metric", "A NAAC metric"]];
const PRESET_KEY = "bu-assign-preset";

// Other screens open the form with something filled in (from a gap in a return, a post in the chart).
export function openDispatch(preset = {}) {
  try { sessionStorage.setItem(PRESET_KEY, JSON.stringify(preset)); } catch { /* the form opens empty */ }
  location.hash = "#/assign";
}

export async function assignView(ctx) {
  let preset = {};
  try { preset = JSON.parse(sessionStorage.getItem(PRESET_KEY) || "{}"); sessionStorage.removeItem(PRESET_KEY); } catch { preset = {}; }
  if (ctx.query.to) preset.to = ctx.query.to;
  const o = await api("/api/tasks/options");
  const terms = ctx.terms;
  const schools = terms.schools;
  const schoolOf = (p) => (schools.some((s) => s.code === p?.unit) ? p.unit : "all");
  let picked = o.people.find((p) => p.code === preset.to) || null;

  // ---- who
  const search = h("input", { type: "search", name: "who", id: "dispatch-who", placeholder: "Type a post, a name or a faculty", autocomplete: "off", role: "combobox",
    "aria-expanded": "false", "aria-controls": "dispatch-people", "aria-label": "Who does it" });
  const list = h("ul", { class: "picker-list", id: "dispatch-people", role: "listbox", hidden: true });
  const pickedEl = h("div", {});
  let matches = [], active = 0;
  const score = (p, q) => {
    const hay = `${p.short} ${p.title} ${p.holder || ""} ${p.unit || ""}`.toLowerCase();
    return q.split(/\s+/).every((w) => hay.includes(w)) ? (p.short.toLowerCase().startsWith(q) ? 0 : 1) + p.tier / 10 : null;
  };
  const renderList = () => {
    list.replaceChildren(...matches.slice(0, 12).map((p, i) => h("li", { role: "presentation" },
      h("button", { type: "button", role: "option", "aria-selected": String(i === active), onclick: () => choose(p) },
        h("strong", {}, p.short), h("span", { class: "small muted" }, [p.holder && p.holder !== p.title ? p.holder : p.title, p.path[0] ? `reports to ${p.path[0].short}` : "the apex"].join(", "))))));
    list.hidden = !matches.length;
    search.setAttribute("aria-expanded", String(!list.hidden));
  };
  search.addEventListener("input", () => {
    const q = search.value.trim().toLowerCase();
    matches = q ? o.people.map((p) => [p, score(p, q)]).filter(([, sc]) => sc !== null).sort((a, b) => a[1] - b[1]).map(([p]) => p) : [];
    active = 0; renderList();
  });
  search.addEventListener("keydown", (e) => {
    if (e.key === "ArrowDown") { active = Math.min(matches.length - 1, active + 1); renderList(); e.preventDefault(); }
    if (e.key === "ArrowUp") { active = Math.max(0, active - 1); renderList(); e.preventDefault(); }
    if (e.key === "Enter" && matches[active]) { e.preventDefault(); choose(matches[active]); }
  });
  function choose(p) {
    picked = p; search.value = ""; matches = []; renderList(); renderPicked();
    school.value = schoolOf(p);
    renderSide(); title.focus();
  }
  function renderPicked() {
    pickedEl.replaceChildren(...(picked ? [h("div", { class: "picked" }, icon("user", 20),
      h("div", { class: "grow" }, h("strong", {}, picked.short), h("span", { class: "sub" }, picked.holder && picked.holder !== picked.title ? `${picked.holder}, ${picked.title}` : picked.title)),
      h("button", { class: "btn small", type: "button", onclick: () => { picked = null; renderPicked(); renderSide(); search.focus(); } }, "Change"))] : []));
    search.hidden = !!picked;
  }

  // ---- what
  const title = h("input", { name: "title", id: "dispatch-title", required: true, maxlength: 200, value: preset.title || "", placeholder: "For example: compile the moot-court register for the AQAR" });
  const detail = h("input", { name: "detail", id: "dispatch-detail", maxlength: 2000, placeholder: "What a good result looks like, and any source to use" });

  // ---- which term's work
  const year = h("select", { name: "academic_year", id: "dispatch-year" }, terms.years.map((y) => h("option", { value: y, selected: y === (ctx.lens.year || terms.current.year) }, y)));
  const semester = h("select", { name: "semester", id: "dispatch-semester" },
    [["odd", "Odd, July to December"], ["even", "Even, January to June"], ["year", "Whole year"]].map(([v, l]) => h("option", { value: v, selected: v === (ctx.lens.semester || terms.current.semester) }, l)));
  const school = h("select", { name: "school", id: "dispatch-school" }, schools.map((s) => h("option", { value: s.code }, s.name)));
  school.value = picked ? schoolOf(picked) : (ctx.scope || "all");
  [year, semester, school].forEach((el) => el.addEventListener("change", () => renderSide()));

  // ---- linked record
  const linkKind = h("select", { name: "link_kind", id: "dispatch-link-kind" }, LINKS.map(([v, l]) => h("option", { value: v, selected: v === (preset.link_kind || "") }, l)));
  const linkRef = h("select", { name: "link_ref", id: "dispatch-link-ref", "aria-label": "Which record" });
  const fillLinks = () => {
    const items = o.links[linkKind.value] || [];
    linkRef.replaceChildren(h("option", { value: "" }, items.length ? "Choose the record" : "None recorded"),
      ...items.map((x) => h("option", { value: x.ref, selected: x.ref === preset.link_ref }, x.label)));
    linkRef.hidden = !linkKind.value;
  };
  linkKind.addEventListener("change", () => { fillLinks(); renderSide(); });

  // ---- when
  const due = h("input", { name: "due_on", id: "dispatch-due", type: "date", required: true, min: plusDays(0), value: preset.due_on || plusDays(7) });
  const presets = [["In 48 hours", plusDays(2)], o.next_sitting ? [`Before the ${o.next_sitting.body}`, o.next_sitting.on.slice(0, 10)] : null, ["In 30 days", plusDays(30)]].filter(Boolean);
  const presetBtns = presets.map(([label, d]) => h("button", { type: "button", "aria-pressed": String(due.value === d), onclick: (e) => {
    due.value = d; presetBtns.forEach((b) => b.setAttribute("aria-pressed", "false")); e.currentTarget.setAttribute("aria-pressed", "true");
  } }, label));
  due.addEventListener("input", () => presetBtns.forEach((b, i) => b.setAttribute("aria-pressed", String(presets[i][1] === due.value))));

  // ---- how it is reported back
  const seg = (name, opts, value) => h("div", { class: "seg", role: "radiogroup", "aria-label": name === "priority" ? "Priority" : "Who verifies" }, opts.map(([v, l]) =>
    h("label", {}, h("input", { type: "radio", name, value: v, checked: v === value }), l)));
  const priority = seg("priority", [["high", "High"], ["normal", "Normal"], ["low", "Low"]], preset.priority || "normal");
  const depth = seg("report_depth", [["supervisor", "Immediate supervisor"], ["unit", "Up to the Dean or head"], ["chain", "The whole line"]], "unit");
  depth.addEventListener("change", () => renderSide());
  const fourEyes = h("input", { type: "checkbox", name: "four_eyes", id: "four-eyes", checked: !!preset.four_eyes });

  // ---- the right-hand side: the path and where it is counted
  const travel = h("ol", { class: "travel" });
  const counted = h("p", { class: "small" });
  function path() {
    if (!picked) return null;
    const d = depth.querySelector("input:checked").value;
    const mineIdx = picked.path.findIndex((a) => a.code === o.me);
    let between;
    if (picked.code === o.me) between = [];
    else if (mineIdx >= 0) between = picked.path.slice(0, mineIdx);
    else {
      // Outside the assigner's own line: the work climbs to the first post both lines share (as the server does).
      const me = o.people.find((p) => p.code === o.me);
      const mine = new Set([o.me, ...(me ? me.path.map((a) => a.code) : o.my_path || [])]);
      const cut = picked.path.findIndex((a) => mine.has(a.code));
      between = cut >= 0 ? picked.path.slice(0, cut) : picked.path;
    }
    let n = d === "supervisor" ? Math.min(1, between.length) : d === "chain" ? between.length : 0;
    if (d === "unit") { for (let i = 0; i < between.length; i++) { n = i + 1; if (between[i].tier <= 4) break; } }
    return { verify: between.slice(0, n), told: between.slice(n) };
  }
  function renderSide() {
    const p = path();
    if (!p) { travel.replaceChildren(h("li", { class: "placeholder" }, "Choose who does it to see the line it will travel.")); }
    else {
      const steps = [[picked.short, "Does the work and reports it with evidence", "now"],
        ...p.verify.map((a) => [a.short, "Verifies it, or returns it with a note", ""]),
        ...p.told.map((a) => [a.short, "Is told when it is reported and closed", "told"]),
        [o.my_short || "You", "Closes it", "you"]];
      travel.replaceChildren(...steps.map(([who, does, kind]) => h("li", { class: kind || null }, h("span", { class: "dot", "aria-hidden": "true" }),
        h("span", {}, h("strong", {}, who), h("span", { class: "sub" }, does)))));
    }
    const sName = schools.find((s) => s.code === school.value)?.name || "Whole university";
    const semName = { odd: "odd semester", even: "even semester", year: "whole year" }[semester.value];
    counted.textContent = `Under ${year.value}, ${semName}, ${sName}: in that school's work on Home, in the Dean's team view${linkKind.value === "metric" ? ", and with the NAAC metric it answers" : ""}.`;
  }

  const send = h("button", { class: "btn primary", type: "submit" }, "Assign the task");
  const err = h("p", { class: "error-text", role: "alert" });
  const formEl = h("form", { class: "assign-form", novalidate: true },
    h("div", { class: "assign-body" },
      h("div", { class: "span-6" }, field("Who does it", h("div", { class: "picker" }, pickedEl, search, list),
        o.my_short && ctx.user.role === "caio" ? "As Chief AI Officer you may assign to any post. The work still reports up its own line." : null)),
      h("div", { class: "span-3" }, field("What is to be done", title)),
      h("div", { class: "span-3" }, field("What done looks like (optional)", detail)),
      h("div", { class: "span-2" }, field("Academic year", year)),
      h("div", { class: "span-2" }, field("Semester", semester)),
      h("div", { class: "span-2" }, field("School", school)),
      h("div", { class: "span-3" }, field("Filed under", h("div", { class: "stack", style: { gap: "8px" } }, linkKind, linkRef))),
      h("div", { class: "span-3" }, field("Due on", h("div", { class: "stack", style: { gap: "8px" } }, due, h("div", { class: "presets" }, presetBtns)))),
      h("div", { class: "span-2" }, field("Priority", priority)),
      h("div", { class: "span-4" }, field("Who verifies before it comes back to you", depth)),
      h("label", { class: "four-eyes span-6", for: "four-eyes" }, fourEyes,
        h("span", {}, h("strong", {}, "Needs a second senior officer's countersignature"), h("span", { class: "sub" }, "For work that will be filed with a regulator or commits the university."))),
      h("div", { class: "span-6" }, err)),
    h("div", { class: "assign-foot" }, send,
      h("a", { class: "btn", href: "#/team/assigned" }, "Cancel"),
      h("button", { class: "btn link", type: "button", onclick: () => openAssign() }, "Assign a framework item instead"),
      h("span", { class: "small muted end" }, "Ctrl+Enter assigns. The assignment is signed into the ledger.")));

  async function submit() {
    err.textContent = "";
    if (!picked) { err.textContent = "Choose who does it."; search.hidden = false; search.focus(); return; }
    if (title.value.trim().length < 3) { err.textContent = "Say what is to be done."; title.focus(); return; }
    if (!due.value) { err.textContent = "Choose the due date."; due.focus(); return; }
    const fd = new FormData(formEl);
    const kind = linkKind.value || null;
    const ref = kind ? linkRef.value || null : null;
    if (kind && !ref) { err.textContent = "Choose the record it is filed under, or choose Nothing else."; linkRef.focus(); return; }
    send.disabled = true;
    try {
      const r = await api("/api/tasks", { method: "POST", body: {
        title: title.value.trim(), detail: detail.value.trim() || null, assignee_position: picked.code, due_on: due.value,
        priority: fd.get("priority"), report_depth: fd.get("report_depth"), four_eyes: fourEyes.checked,
        academic_year: year.value, semester: semester.value, school: school.value,
        link_kind: kind, link_ref: ref, link_label: kind ? linkRef.selectedOptions[0]?.textContent.slice(0, 200) : null } });
      const who = picked.short;
      location.hash = "#/team/assigned";
      toast(`Assigned to ${who}. It is on their list and their supervisors' team view.`, "", { label: "Undo", run: async () => {
        try { await api(`/api/tasks/${r.id}/withdraw`, { method: "POST", body: { note: "Withdrawn with Undo straight after assigning" } }); toast("Withdrawn. The ledger keeps the assignment and the withdrawal."); }
        catch (e2) { toast(e2.message, "bad"); }
        window.dispatchEvent(new HashChangeEvent("hashchange"));
      } });
    } catch (e) { err.textContent = e.message; send.disabled = false; }
  }
  formEl.addEventListener("submit", (e) => { e.preventDefault(); submit(); });
  formEl.addEventListener("keydown", (e) => { if ((e.ctrlKey || e.metaKey) && e.key === "Enter") { e.preventDefault(); submit(); } });

  fillLinks(); renderPicked(); renderSide();
  setTimeout(() => (picked ? title : search).focus(), 0);
  return h("div", { class: "page fit" },
    pageHead(tr("Assign a task"), "Every task belongs to a year, a semester and a school, so it is counted with that term's work."),
    h("div", { class: "assign-grid" },
      h("section", { class: "panel flush assign-card", "aria-label": "The task" }, formEl),
      h("aside", { class: "assign-side" },
        h("section", { class: "panel" }, h("h2", { class: "h-sm" }, "How it will travel"), travel),
        h("section", { class: "panel" }, h("h2", { class: "h-sm" }, "Where it will be counted"), counted))));
}
