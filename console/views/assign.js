// One Assign form for every framework. Each choice narrows the next: framework, criterion or thrust area,
// metric or parameter, then only the people who work in the owner office. The work then runs the usual loop:
// submitted with evidence, reviewed by a second officer, approved or returned, all in the ledger.
import { api, drawer, field, form, h, toast } from "../ui.js";

const plusDays = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return d.toISOString().slice(0, 10); };

export async function openAssign(preset = {}) {
  let o;
  try { o = await api("/api/assign/options"); } catch (err) { toast(err.message, "bad"); return; }
  const open = new Set(o.open);
  const fwSel = h("select", { name: "framework", required: true });
  const grpSel = h("select", { name: "group", required: true });
  const itemSel = h("select", { name: "item", required: true });
  const personSel = h("select", { name: "assigned_to", required: true });
  const ownerNote = h("p", { class: "small muted", "aria-live": "polite" });
  const due = h("input", { name: "due_on", type: "date", required: true, min: plusDays(0), value: plusDays(30) });
  const fill = (sel, opts, placeholder) => sel.replaceChildren(h("option", { value: "" }, placeholder),
    ...opts.map(([v, label, disabled]) => h("option", { value: v, disabled: !!disabled }, label)));

  const fw = () => o.frameworks.find((f) => f.code === fwSel.value);
  const grp = () => fw()?.groups.find((g) => g.code === grpSel.value);
  const item = () => grp()?.items.find((i) => i.ref === itemSel.value);

  function onFramework() {
    fill(grpSel, (fw()?.groups || []).map((g) => [g.code, `${g.label} (${g.items.length})`]), "Choose a criterion or area");
    grpSel.disabled = !fw();
    onGroup();
  }
  const mayAssign = (i) => o.my_offices.includes(i.office);
  function onGroup() {
    fill(itemSel, (grp()?.items || []).map((i) => [i.ref, open.has(i.ref) ? `${i.label} (work already open)` : !mayAssign(i) ? `${i.label} (assigned by the ${i.office} office or the Registrar)` : i.label,
      open.has(i.ref) || !mayAssign(i)]),
      "Choose the metric, parameter or item");
    itemSel.disabled = !grp();
    onItem();
  }
  function onItem() {
    const it = item();
    const who = it ? o.people.filter((p) => p.offices.includes(it.office)) : [];
    fill(personSel, who.map((p) => [p.login, `${p.display_name} (${p.login})`]), it ? "Choose who does it" : "Choose an item first");
    personSel.disabled = !it;
    if (it?.days) due.value = plusDays(it.days);
    ownerNote.textContent = !it ? "" : `Owner office: ${it.office}. Only people who work in it are listed.${it.indicator ? ` Key indicator ${it.indicator}.` : ""}`;
  }
  fill(fwSel, o.frameworks.map((f) => [f.code, f.label]), "Choose a framework");
  fwSel.addEventListener("change", onFramework);
  grpSel.addEventListener("change", onGroup);
  itemSel.addEventListener("change", onItem);
  if (preset.framework) { fwSel.value = preset.framework; onFramework(); } else { grpSel.disabled = itemSel.disabled = personSel.disabled = true; }

  const { close } = drawer("Assign work", form([
    h("p", { class: "muted" }, "Pick from the top down; each list shows only what fits the choice above it."),
    field("1. Framework", fwSel),
    field("2. Criterion or thrust area", grpSel),
    field("3. Metric, parameter or item", itemSel),
    ownerNote,
    field("4. Assigned to", personSel),
    h("div", { class: "cols" },
      field("Due on", due),
      field("Priority", h("select", { name: "priority" }, h("option", { value: "normal" }, "Normal"), h("option", { value: "high" }, "High"), h("option", { value: "low" }, "Low")))),
    field("Note for the officer", h("textarea", { name: "note", rows: 3, maxlength: 500, placeholder: "For example: answer for all six schools, with the 2025-26 figures." })),
  ], "Assign the work", async (fd) => {
    const it = item();
    if (!it) throw new Error("Choose the metric, parameter or item.");
    if (!fd.get("assigned_to")) throw new Error("Choose who does it.");
    const body = { office: it.office, assigned_to: fd.get("assigned_to"), due_on: fd.get("due_on"), priority: fd.get("priority"), note: fd.get("note") || null };
    if (it.metric_id) body.metric_id = it.metric_id; else if (it.catalog_id) body.catalog_id = it.catalog_id; else body.ref = it.ref;
    await api("/api/directives", { method: "POST", body });
    close();
    toast(`Assigned to ${fd.get("assigned_to")} as a Directive (see Tasks → Assigned by me / My tasks and Quality → Directives).`);
    window.dispatchEvent(new HashChangeEvent("hashchange"));
  }), { subtitle: "Allocation, then submission with evidence, then a second officer's review" });
}
