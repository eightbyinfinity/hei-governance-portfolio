// Programme accreditation self-assessment (12.11): NBA criteria with their marks for the engineering and computing
// programmes, NABH chapters for the dental hospital. The criteria are the bodies' own; every status and score is
// entered by an officer, with a note, and written to the ledger.
import { api, dataTable, drawer, field, fmtDate, form, h, meter, select, src, titleCell, toast } from "../ui.js";

const STATUS = { not_started: ["Not started", ""], in_progress: ["In progress", "warn"], partly: ["Partly met", "warn"], met: ["Met", "ok"] };
const chip = (st) => { const [l, k] = STATUS[st] || STATUS.not_started; return h("span", { class: `chip ${k}` }, l); };

export async function programmeScorecard(ctx, short) {
  const d = await api("/api/programme-accreditation");
  const fw = d.frameworks.find((f) => f.short === short);
  if (!fw) return null;
  let unit = fw.units.find((u) => u.unit === (ctx.query.unit || "").toUpperCase()) || fw.units.find((u) => u.unit === fw.unit_default) || fw.units[0];
  const host = h("div", {});
  const unitSel = select("unit", ctx.faculties.map((f) => [f.code, f.name]), unit.unit, { "aria-label": "Unit assessed",
    onchange: () => { location.hash = ctx.href(ctx.path.join("/"), { unit: unitSel.value }); } });

  function render() {
    const done = unit.items.filter((i) => i.entry?.status === "met").length;
    host.replaceChildren(h("section", { class: "panel flush" },
      h("div", { class: "panel-head" },
        h("div", {}, h("h2", {}, fw.name),
          h("p", {}, `${fw.applies_to} `, src("framework", fw.reference, fw.url))),
        h("div", { class: "row" }, h("label", { class: "small muted", for: "pa-unit" }, "Unit"), Object.assign(unitSel, { id: "pa-unit" }))),
      h("div", { class: "counter-row", style: { padding: "0 var(--s3) var(--s3)" } },
        h("span", { class: "counter" }, h("b", {}, `${done} of ${unit.items.length}`), h("span", {}, fw.scored ? "criteria met" : "chapters met")),
        h("span", { class: "counter" }, h("b", {}, String(unit.started)), h("span", {}, "started")),
        fw.scored ? h("span", { class: "counter", title: "Self-assessed marks, only for the criteria that have a score" },
          h("b", {}, unit.score === null ? "None yet" : `${unit.score} of ${unit.scored_of}`), h("span", {}, `self-assessed marks (of ${fw.total} in all)`)) : null),
      dataTable({ caption: `${fw.short} self-assessment for ${unit.name}`, rows: unit.items, onOpen: d.can_enter ? (it) => entryDrawer(ctx, fw, unit, it) : null, columns: [
        { key: "code", label: fw.scored ? "Criterion" : "Chapter", sort: (i) => i.ord },
        { key: "title", label: "Title", title: true, render: (i) => titleCell(i.title, i.hint ? `Evidence: ${i.hint}` : i.level) },
        fw.scored ? { key: "marks", label: "Marks", num: true, render: (i) => String(i.marks) } : { key: "level", label: "Group" },
        fw.scored ? { key: "score", label: "Self-assessed", num: true, render: (i) => i.entry?.score === null || i.entry?.score === undefined ? h("span", { class: "muted" }, "None")
          : h("div", { style: { minWidth: "110px" } }, `${i.entry.score} `, meter((100 * i.entry.score) / i.marks, "")) } : null,
        { key: "status", label: "Status", sort: (i) => i.entry?.status || "", render: (i) => chip(i.entry?.status) },
        { key: "by", label: "Last entry", render: (i) => i.entry ? `${i.entry.entered_by}, ${fmtDate(i.entry.entered_at.slice(0, 10))}` : h("span", { class: "muted" }, "None") },
      ].filter(Boolean) }),
      h("p", { class: "small muted", style: { padding: "var(--s2) var(--s3) var(--s3)" } }, fw.note,
        d.can_enter ? " Select a row to record its status." : " The Quality office records the statuses.")));
  }
  render();
  return host;
}

function entryDrawer(ctx, fw, unit, it) {
  const e = it.entry || {};
  drawer(`${it.code}. ${it.title}`, form([
    field("Status", select("status", Object.entries(STATUS).map(([k, [l]]) => [k, l]), e.status || "in_progress")),
    fw.scored ? field(`Self-assessed marks (0 to ${it.marks})`, h("input", { name: "score", type: "number", min: 0, max: it.marks, step: "0.5", value: e.score ?? "" }),
      "Leave empty until the evidence for the criterion is gathered.") : null,
    field("Note", h("textarea", { name: "note", rows: 4, maxlength: 600 }, e.note || ""), "What is in place, what is missing, who is working on it."),
  ].filter(Boolean), "Save", async (fd) => {
    await api(`/api/programme-accreditation/${encodeURIComponent(fw.code)}/${unit.unit}/${encodeURIComponent(it.code)}`, { method: "PUT",
      body: { status: fd.get("status"), score: fd.get("score") === null || fd.get("score") === "" ? null : Number(fd.get("score")), note: fd.get("note") || "" } });
    toast("Saved. The ledger records the entry.");
    ctx.reload();
  }), { subtitle: `${fw.short}, ${unit.name}` });
}
