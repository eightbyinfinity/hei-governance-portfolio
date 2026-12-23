// Phase 3: the copilot in the interface. It drafts and checks; an officer reads, edits if needed, and approves.
// Every draft says who drafted it (Claude or the console's template); nothing changes until approval.
import { api, drawer, empty, field, fileInput, fmt, fmtDate, form, h, icon, openDialog, select, toast, uploadEvidence, verdict } from "../ui.js";

export const modelLabel = (m) => (m === "template" ? "Drafted by the console's template (AI off)" : `Drafted by ${m}`);
export const modelChip = (m) => h("span", { class: `chip ${m === "template" ? "" : "seal"}`, title: modelLabel(m) }, m === "template" ? "Template" : "Claude");

function useAiBox(ai) {
  if (!ai?.active) return { el: h("p", { class: "small muted" }, ai?.note || "AI is switched off; the console's template drafts instead."), value: () => false };
  const box = h("input", { type: "checkbox", name: "use_ai", checked: true, id: "use-ai" });
  return { el: h("label", { class: "check", for: "use-ai" }, box, ` Draft with ${ai.model}`), value: () => box.checked };
}

// A draft under review: the text in an editable box, the model that wrote it, approve or discard.
export function reviewDraft(ctx, d, { title, approveLabel, after, editable = true, intro } = {}) {
  const ta = editable ? h("textarea", { name: "text", rows: 18, style: { minHeight: "320px" } }, d.output.text) : null;
  const status = h("div", {});
  const approve = h("button", { class: "btn primary", type: "button", onclick: async () => {
    approve.disabled = true;
    try {
      const r = await api(`/api/drafts/${d.id}/approve`, { method: "POST", body: editable ? { text: ta.value } : {} });
      close(); toast(`Approved. Ledger entry #${r.ledger_seq} records you, ${r.edited ? "your edits" : "no edits"} and the drafter.`); (after || ctx.reload)(r);
    } catch (err) { status.replaceChildren(h("p", { class: "error-text" }, err.message)); approve.disabled = false; }
  } }, approveLabel || "Approve");
  const discard = h("button", { class: "btn", type: "button", onclick: async () => {
    await api(`/api/drafts/${d.id}/discard`, { method: "POST", body: { note: "Discarded on review" } });
    close(); toast("Draft discarded. The ledger notes it."); ctx.reload();
  } }, "Discard");
  const { close } = drawer(title || "Review the draft", h("div", { class: "stack-lg" },
    h("div", { class: "row" }, modelChip(d.model), h("span", { class: "small muted" }, `${modelLabel(d.model)}, ${fmtDate(d.created_at)}. Nothing is recorded until you approve.`)),
    d.warning ? h("p", { class: "notice warn" }, d.warning) : null,
    intro || null,
    ta ? field("Draft", ta, "Edit anything before approving. The ledger records whether you changed it.") : null,
    status,
    h("div", { class: "actions" }, approve, discard)), { subtitle: "Copilot draft" });
}

// ------------------------------------------------ council minutes
export function draftMinutesDrawer(ctx, m, ai) {
  const choice = useAiBox(ai);
  const { close } = drawer("Draft the minutes", form([
    h("p", { class: "muted" }, "The draft is built from the sitting's attendance, agenda and resolutions, plus your notes. Nothing is recorded until you approve it."),
    field("Secretary's notes", h("textarea", { name: "notes", rows: 10, maxlength: 12000, placeholder: "Points discussed, who spoke, anything decided that is not a resolution" }),
      "Optional. The draft never invents names or figures; gaps are marked [to confirm]."),
    choice.el,
  ], "Prepare the draft", async (fd) => {
    const d = await api(`/api/meetings/${encodeURIComponent(m.id)}/draft-minutes`, { method: "POST", body: { notes: fd.get("notes") || "", use_ai: choice.value() } });
    close();
    reviewDraft(ctx, d, { title: "Review the draft minutes", approveLabel: "Approve and record the minutes",
      intro: h("p", { class: "small muted" }, "Once approved, the minutes are recorded exactly as below and go to the Registrar and the Chair of Council to sign.") });
  }), { subtitle: `Sitting ${m.number}` });
}

// ------------------------------------------------ action-taken report
export async function draftAtr(ctx, r, ai) {
  try {
    const d = await api(`/api/atr/${encodeURIComponent(r.atr_id)}/draft`, { method: "POST", body: { use_ai: !!ai?.active } });
    reviewDraft(ctx, d, { title: `Draft action-taken report, item ${r.item_no}`, approveLabel: "Approve the text",
      intro: h("p", { class: "small muted" }, "Approving keeps the text ready in the action-taken form. You still submit it with its evidence, and a second officer closes it.") });
  } catch (err) { toast(err.message, "bad"); }
}

// ------------------------------------------------ evidence check (from a directive's review)
export async function checkEvidence(ctx, evidenceId, metric, ai) {
  const out = h("div", {}, verdict(null, "Checking the file against the metric…"));
  const { close } = drawer(`Check evidence for NAAC ${metric}`, out, { subtitle: "Copilot check" });
  try {
    const d = await api("/api/copilot/evidence-check", { method: "POST", body: { evidence_id: evidenceId, metric, use_ai: !!ai?.active } });
    const o = d.output;
    const kind = o.verdict === "satisfies" ? true : o.verdict === "does not satisfy" ? false : null;
    const approve = h("button", { class: "btn primary", type: "button", onclick: async () => {
      const r = await api(`/api/drafts/${d.id}/approve`, { method: "POST", body: {} }); close(); toast(`Check accepted. Ledger entry #${r.ledger_seq}.`);
    } }, "Accept this check");
    const discard = h("button", { class: "btn", type: "button", onclick: async () => { await api(`/api/drafts/${d.id}/discard`, { method: "POST", body: { note: "Not accepted" } }); close(); } }, "Discard");
    out.replaceChildren(h("div", { class: "stack-lg" },
      h("div", { class: "row" }, modelChip(d.model), h("span", { class: "small muted" }, modelLabel(d.model))),
      d.warning ? h("p", { class: "notice warn" }, d.warning) : null,
      verdict(kind, `The file ${o.verdict} the metric`, o.reasons),
      h("ul", { class: "files" }, o.checks.map((c) => h("li", {}, h("span", { class: `chip ${c.ok === true ? "ok" : c.ok === false ? "bad" : ""}` }, c.ok === true ? "Yes" : c.ok === false ? "No" : "Unclear"), " ", c.check,
        h("span", { class: "sub" }, c.detail)))),
      o.missing?.length ? h("p", {}, h("strong", {}, "Missing: "), o.missing.join("; ")) : null,
      h("p", { class: "small muted" }, "The check advises the reviewer; the decision to approve or return stays with the reviewing officer."),
      h("div", { class: "actions" }, approve, discard)));
  } catch (err) { out.replaceChildren(verdict(false, "The check could not run", err.message)); }
}

// ------------------------------------------------ reading figures from a file
export function extractDrawer(ctx, ai) {
  const offices = ctx.user.writable_offices || [];
  if (!offices.length) return toast("Your role reads records; it does not change figures.", "bad");
  const choice = useAiBox(ai);
  const host = h("div", {});
  const { close } = drawer("Read figures from a file", h("div", { class: "stack-lg" },
    form([
      h("p", { class: "muted" }, "Upload a data template, statement or report (PDF with a text layer, Excel, CSV or text). The values found are shown beside the place they came from; nothing changes until you choose which to apply."),
      field("File", fileInput()),
      field("Keep the file in the vault of", select("office", offices.map((o) => [o, ctx.officeName(o)]), offices.includes("QUALITY") ? "QUALITY" : offices[0])),
      choice.el,
    ], "Read the file", async (fd) => {
      const file = fd.get("file");
      if (!file || !file.size) throw new Error("Choose a file. It must not be empty.");
      const ev = await uploadEvidence(file, `Source of figures: ${file.name}`.slice(0, 180), fd.get("office"));
      const d = await api("/api/copilot/extract", { method: "POST", body: { evidence_id: ev.id, use_ai: choice.value() } });
      host.replaceChildren(extractReview(ctx, d, close));
    }),
    host), { subtitle: "Copilot" });
}

function extractReview(ctx, d, close) {
  if (d.output.unreadable) return verdict(false, "The file could not be read", d.output.unreadable);
  const items = d.output.items;
  if (!items.length) return empty("No value next to an academic year was found.", "The file is kept in the vault; enter the figures in the crosswalk instead.");
  const figs = d.output.figures;
  const rows = items.map((it, i) => {
    const pick = h("input", { type: "checkbox", "aria-label": `Apply value ${i + 1}`, checked: !!it.figure });
    const fsel = select(`f${i}`, [["", "Choose a figure"], ...figs.map((f) => [f.code, `${f.name} (${f.unit})`])], it.figure || "", { "aria-label": "Figure" });
    const year = h("input", { value: it.year || "", class: "num-in", "aria-label": "Year", style: { width: "96px" } });
    const val = h("input", { type: "number", step: "any", value: it.value, class: "num-in", "aria-label": "Value" });
    return { it, pick, fsel, year, val };
  });
  const err = h("p", { class: "error-text", hidden: true });
  return h("div", { class: "stack-lg" },
    h("div", { class: "row" }, modelChip(d.model), h("span", { class: "small muted" }, `${items.length} values found in ${d.input.file}. ${modelLabel(d.model)}.`)),
    d.warning ? h("p", { class: "notice warn" }, d.warning) : null,
    h("div", { class: "table-wrap" }, h("table", {},
      h("thead", {}, h("tr", {}, h("th", {}, "Apply"), h("th", {}, "Found"), h("th", {}, "Figure"), h("th", {}, "Year"), h("th", { class: "num" }, "Value"))),
      h("tbody", {}, rows.map((r) => h("tr", {}, h("td", {}, r.pick), h("td", { class: "wrap" }, r.it.label || "Value", h("span", { class: "sub" }, r.it.where)),
        h("td", {}, r.fsel), h("td", {}, r.year), h("td", { class: "num" }, r.val)))))),
    err,
    h("div", { class: "actions" },
      h("button", { class: "btn primary", type: "button", onclick: async () => {
        const chosen = rows.filter((r) => r.pick.checked).map((r) => ({ figure: r.fsel.value, year: r.year.value.trim(), value: Number(r.val.value), where: r.it.where }));
        try {
          const res = await api(`/api/drafts/${d.id}/approve`, { method: "POST", body: { items: chosen } });
          close(); toast(`${res.applied.length} figures corrected. Each is in the ledger and reaches every return that uses it.`); ctx.reload();
        } catch (e) { err.textContent = e.message; err.hidden = false; }
      } }, "Apply the chosen values"),
      h("button", { class: "btn", type: "button", onclick: async () => { await api(`/api/drafts/${d.id}/discard`, { method: "POST", body: { note: "Nothing applied" } }); close(); } }, "Discard")));
}

// ------------------------------------------------ ask the console
export function askDialog(ctx) {
  const out = h("div", { class: "stack" });
  const q = h("input", { type: "search", name: "q", placeholder: "For example: students per teacher, or NAAC 4.1.4", "aria-label": "Question", maxlength: 500 });
  const run = async (e) => {
    e?.preventDefault();
    if (q.value.trim().length < 3) return;
    out.replaceChildren(h("p", { class: "muted" }, "Looking through the records…"));
    try {
      const st = await api("/api/ai/status");
      const d = await api("/api/copilot/ask", { method: "POST", body: { question: q.value.trim(), use_ai: st.active } });
      const recs = d.output.records;
      out.replaceChildren(...[
        h("div", { class: "row" }, modelChip(d.model), h("span", { class: "small muted" }, d.model === "template" ? "Records found by the console; AI is off." : `Answer by ${d.model}, from the records listed.`)),
        d.warning ? h("p", { class: "notice warn" }, d.warning) : null,
        h("p", { class: "prose" }, d.output.text),
        recs.length ? h("ol", { class: "files answer-records" }, recs.map((r, i) => h("li", {},
          h("strong", {}, `[R${i + 1}] `), r.route ? h("a", { href: r.route, onclick: () => dlg.close() }, r.title) : r.title,
          h("span", { class: "sub" }, `${r.kind}. ${Object.entries(r.values || {}).slice(-5).map(([k, v]) => `${k}: ${typeof v === "number" ? fmt(v, r.unit) : v}`).join("; ")}${r.source ? `. Source: ${r.source}` : ""}`)))) : null].filter(Boolean));
    } catch (err) { out.replaceChildren(h("p", { class: "error-text" }, err.message)); }
  };
  const f = h("form", { class: "ask-form", onsubmit: run }, q, h("button", { class: "btn primary", type: "submit" }, "Ask"));
  const dlg = openDialog("Ask the console", h("div", { class: "stack-lg ask" },
    h("p", { class: "small muted" }, "Answers come only from this console's records, and each lists the records it used."), f, out));
  setTimeout(() => q.focus(), 30);
}
