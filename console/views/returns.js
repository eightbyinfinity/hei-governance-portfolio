// Phase 2: returns built from one set of figures. The AQAR, the crosswalk between NAAC, NIRF, NBA and AISHE,
// the NIRF data return, the projections and the evidence of the Cycle 1 folder. Every value shows its source or says "Missing".
import { cycle, hospital, hospitalKind } from "../inst.js";
import { t } from "../i18n.js";
import { openDispatch } from "./dispatch.js";
import { extractDrawer, reviewDraft } from "./copilot.js";
import { api, dataTable, drawer, empty, field, fileInput, fileItem, figures, fmt, fmtDate, form, h, icon, meter, num, select, src, titleCell,
  toast, uploadEvidence } from "../ui.js";
import { inspectorPane, kv, queuePane, strip, workbench } from "../kit.js";

const STATUS_KIND = { sourced: "ok", no_evidence: "warn", confirm: "warn", missing: "bad" };
const KB = (n) => (n >= 1e9 ? `${(n / 1e9).toFixed(1)} GB` : n >= 1e6 ? `${(n / 1e6).toFixed(1)} MB` : n >= 1e3 ? `${Math.round(n / 1e3)} KB` : n ? `${n} B` : "");
const AREA = { metric: "Supporting documents", dvv: "DVV response", "re-dvv": "Re-validation (re-DVV)", qlm: "Qualitative response", "data-template": "Data template" };
const statusChip = (status, labels) => h("span", { class: `chip ${STATUS_KIND[status] || ""}` }, labels[status] || status);
const srcKind = (id) => (id === "ENTERED" ? "entered" : id === "COMPUTED" ? "computed" : id === "WHAT-IF" ? "what-if" : "official");

// ------------------------------------------------ evidence files of one metric (used by the NAAC metric drawer)
export async function metricEvidence(ctx, code) {
  const d = await api(`/api/accreditation/NAAC-HS/${encodeURIComponent(code)}`);
  const groups = {};
  d.files.forEach((f) => { (groups[f.area] ||= []).push(f); });
  const fileRow = (f) => fileItem(f, { corpus: d.corpus, meta: [f.part ? `Part ${f.part}` : null, f.year, f.kind] });
  const files = d.files.length ? h("div", { class: "stack" },
    h("h3", {}, `Evidence in the ${cycle()} folder (${d.files.length} ${d.files.length === 1 ? "file" : "files"})`),
    Object.entries(groups).map(([area, list]) => {
      const cap = 20;
      const ul = h("ul", { class: "file-list" }, list.slice(0, cap).map(fileRow));
      if (list.length > cap) {
        const moreLi = h("li", { class: "file-more" });
        const expandBtn = h("button", {
          type: "button",
          class: "btn small",
          onClick: () => { ul.replaceChildren(...list.map(fileRow)); },
        }, `Show all ${list.length} files (${list.length - cap} more)`);
        moreLi.append(expandBtn);
        ul.append(moreLi);
      }
      return h("details", { class: "fold", open: list.length <= 6 },
        h("summary", {}, `${AREA[area] || area} (${list.length})`),
        ul);
    }),
    h("p", { class: "small muted" }, d.corpus.available ? "Open shows a file in the browser's viewer; Download saves it."
      : "The Cycle 1 evidence files show as Path only until the evidence folder is set in Administration, Set-up; then they open and download as the actual documents. Files uploaded to the vault open and download now."))
    : h("p", { class: "muted" }, `No file in the ${cycle()} evidence folder belongs to this metric.`);
  const check = d.check ? h("div", { class: "stack" }, h("h3", {}, "Recomputed from the figures"),
    h("p", { class: `notice ${d.check.agree ? "ok" : d.check.agree === false ? "bad" : ""}` },
      `${d.check.label}: ${d.check.value}${d.check.unit === "%" ? "%" : ` ${d.check.unit}`} from ${d.check.formula}. `,
      d.check.agree ? `This agrees with the ${cycle()} value (${d.check.reported}).` : d.check.agree === false ? `${cycle()} reported ${d.check.reported}: the figures no longer support it.` : ""),
    h("a", { class: "btn small", href: ctx.href("quality/crosswalk") }, "Open the crosswalk")) : null;
  const vals = d.values.length ? h("div", { class: "stack" }, h("h3", {}, "Year by year"), h("div", { class: "table-wrap" }, h("table", {},
    h("thead", {}, h("tr", {}, h("th", {}, "Year"), h("th", { class: "num" }, "Value"), h("th", {}, "Source"))),
    h("tbody", {}, d.values.map((v) => h("tr", {}, h("td", {}, v.year), h("td", { class: "num" }, v.value),
      h("td", {}, src(v.source_kind, v.entered_by ? `Entered by ${v.entered_by}` : `${v.source_title}. ${v.note || ""}`), v.note ? h("span", { class: "sub" }, v.note) : null))))))) : null;
  return h("div", { class: "stack-lg" }, check, vals, files);
}

// ------------------------------------------------ AQAR (14.0, stage 3)
// One workbench for the whole return. The year follows the ribbon. Left, every item of the return: Part A (the
// Extended Profile and the institution's texts), Part B (the metrics, criterion by criterion) and Part C (the plan),
// filtered by part, criterion, status and kind. Right, completeness by criterion until an item is picked; then the
// item, with its value form shaped to what NAAC asks (narrative, Option A to E, or a number with its unit), its source,
// and its evidence with Open and Download.
export async function aqarTab(ctx) {
  const { years } = await api("/api/aqar-years");
  const year = ctx.query.year || (years.includes(ctx.lens.year) ? ctx.lens.year : years[years.length - 1]);
  const a = await api(`/api/aqar/${year}`);
  const L = a.status_labels;
  const items = [
    ...a.part_a.profile.map((p) => ({ k: `A:${p.ref}`, part: "A", crit: "A", type: "profile", code: p.ref, title: p.label, status: p.status, p })),
    ...a.part_a.text.map((t) => ({ k: `A:${t.key}`, part: "A", crit: "A", type: "text", code: "Text", title: t.label, status: t.status, t })),
    ...a.part_b.flatMap((c) => c.metrics.map((m) => ({ k: `B:${m.code}`, part: "B", crit: String(c.criterion), type: "metric", code: m.code, title: m.title, status: m.status, m, c }))),
    ...a.part_c.text.map((t) => ({ k: `C:${t.key}`, part: "C", crit: "C", type: "text", code: "Plan", title: t.label, status: t.status, t })),
  ];
  const reopen = (k) => { const want = ctx.href("quality/aqar", { year, open: k }); if (location.hash !== want) location.hash = want; else ctx.reload(); };
  const queue = queuePane({
    title: `AQAR ${a.year}`, items, key: (x) => x.k, searchLabel: "Search metric number or words",
    note: a.year === ctx.lens.year ? "The year chosen in the ribbon" : `Ribbon year has no AQAR; showing ${a.year}`,
    text: (x) => `${x.code} ${x.title} ${x.m?.value || ""}`,
    filters: [
      { id: "crit", label: "Parts and criteria", all: "Every part", options: [["A", "Part A: the institution"], ...a.part_b.map((c) => [String(c.criterion), `Criterion ${c.criterion}: ${c.name}`]), ["C", "Part C: plan of action"]], test: (x, v) => x.crit === v },
      { id: "status", label: "Statuses", options: Object.entries(L).map(([k, v]) => [k, v]), test: (x, v) => x.status === v },
      { id: "kind", label: "Kinds", options: [["Q", "Quantitative (QnM)"], ["L", "Qualitative (QlM)"]], test: (x, v) => x.type === "metric" && x.m.kind === v },
    ],
    row: (x) => ({
      meta: [statusChip(x.status, L), x.type === "metric" ? h("span", { class: "chip" }, x.m.kind === "Q" ? "QnM" : "QlM") : h("span", {}, x.part === "A" ? "Part A" : "Part C")],
      title: `${x.code === "Text" || x.code === "Plan" ? "" : `${x.code} `}${x.title}`,
      aside: x.type === "metric" ? (x.m.value ? String(x.m.value).slice(0, 18) : null) : x.type === "profile" ? (x.p.value === null ? null : num(x.p.value)) : null,
      sub: x.type === "metric" ? `${x.m.ki_name || ""}${x.m.evidence_count ? `, ${x.m.evidence_count} evidence files` : ""}` : x.type === "profile" ? (x.p.source || "No source yet") : (x.t.text ? x.t.text.slice(0, 90) : "Not written yet"),
      tone: x.status === "missing" ? "bad" : x.status === "confirm" || x.status === "no_evidence" ? "warn" : "",
    }),
    onPick: (x) => bench.show(x ? itemPane(x) : overview()),
  });
  const yearSel = select("year", years.map((y) => [y, y === "2023-24" ? `${y} (rehearsal from ${cycle()} data)` : y]), a.year,
    { "aria-label": "AQAR year", onchange: () => { location.hash = ctx.href("quality/aqar", { year: yearSel.value }); } });

  function overview() {
    return inspectorPane({
      title: `AQAR ${a.year}: draft`, sub: a.note,
      actions: [yearSel,
        h("a", { class: "btn small", href: `/api/aqar/${year}/export.csv`, download: `AQAR-${year}-draft.csv` }, icon("download", 16), "CSV"),
        h("a", { class: "btn small", href: `/api/aqar/${year}/export.json`, download: `AQAR-${year}-draft.json` }, icon("download", 16), "JSON")],
      tabs: [{ id: "o", label: "Completeness", render: () => h("div", { class: "stack-lg" },
        strip([
          { label: "Complete, with evidence", value: `${a.complete_pct}%`, meta: `${a.totals.sourced} of ${a.items} items` },
          { label: `Carried from ${cycle()}`, value: String(a.totals.confirm), meta: "Each to be confirmed", tone: a.totals.confirm ? "warn" : "" },
          { label: "Value without evidence", value: String(a.totals.no_evidence), tone: a.totals.no_evidence ? "warn" : "" },
          { label: "Missing", value: String(a.totals.missing), tone: a.totals.missing ? "bad" : "" },
        ]),
        h("table", { class: "table compact" }, h("caption", { class: "sr-only" }, "Completeness by criterion"),
          h("thead", {}, h("tr", {}, h("th", { scope: "col" }, "Criterion"), h("th", { scope: "col", class: "num" }, "Complete"), h("th", { scope: "col" }, "Progress"),
            h("th", { scope: "col", class: "num" }, "To confirm"), h("th", { scope: "col", class: "num" }, "Missing"))),
          h("tbody", {}, a.part_b.map((c) => h("tr", {},
            h("th", { scope: "row" }, `${c.criterion}. ${c.name}`, h("span", { class: "sub" }, ctx.officeName(c.office))),
            h("td", { class: "num" }, `${c.counts.sourced} of ${c.metrics.length}`),
            h("td", {}, h("div", { class: "meter-cell" }, meter(c.complete_pct, c.complete_pct < 25 ? "bad" : ""))),
            h("td", { class: "num" }, String(c.counts.confirm)),
            h("td", { class: "num" }, c.counts.missing ? h("span", { class: "chip bad" }, String(c.counts.missing)) : "0"))))),
        h("p", { class: "small muted" }, `${a.reference}. Generated ${fmtDate(a.generated_at)} from recorded figures and the ${cycle()} evidence folder. `,
          "Nothing in this draft is typed by hand except what an officer entered, and each such value is in the ledger.")) }],
    });
  }

  function itemPane(x) {
    if (x.type === "text") {
      const t = x.t, can = ctx.user.writable_offices.includes(t.office);
      return inspectorPane({ title: t.label, sub: x.part === "A" ? "Part A: the institution" : "Part C: plan of action", back: () => queue.clear(),
        chips: [statusChip(t.status, L)],
        actions: can && t.key !== "a.contact" ? [h("button", { class: "btn small", type: "button", onclick: async () => {
          try {
            const d = await api(`/api/aqar/${a.year}/text/${t.key}/draft`, { method: "POST", body: { use_ai: true } });
            reviewDraft(ctx, d, { title: `Draft: ${t.label}`, approveLabel: "Approve and save the text",
              intro: h("p", { class: "small muted" }, "Drafted from the year's completed duties, approved directives, sittings and open warnings. Check every line; [to confirm] marks a gap.") });
          } catch (err) { toast(err.message, "bad"); }
        } }, icon("spark", 16), "Draft with the copilot")] : [],
        tabs: [{ id: "t", label: "Text", render: () => can ? form([field("Text", h("textarea", { name: "text", rows: 12, maxlength: 6000, required: true }, t.text || ""),
          t.source ? `${t.source}, ${fmtDate(t.entered_at)}.` : "Not written yet.")], "Save the text", async (fd) => {
            await api(`/api/aqar/${a.year}/text/${t.key}`, { method: "PUT", body: { text: fd.get("text") } });
            toast("Saved. The ledger records who wrote it."); reopen(x.k);
          }) : h("div", { class: "stack" }, t.text ? h("p", { class: "prose" }, t.text) : h("p", { class: "muted" }, "Not written yet."),
            h("p", { class: "small muted" }, `Written by ${ctx.officeName(t.office)}.`)) }] });
    }
    if (x.type === "profile") {
      const p = x.p;
      return inspectorPane({ title: p.label, sub: `${/^Extended Profile/.test(p.ref) ? p.ref : `Extended Profile ${p.ref}`}, ${a.year}`, back: () => queue.clear(), chips: [statusChip(p.status, L), p.mismatch ? h("span", { class: "chip warn" }, "Sources differ") : null].filter(Boolean),
        tabs: [{ id: "d", label: "Figure", render: () => h("div", { class: "stack-lg" },
          kv([["Value", p.value === null ? null : num(p.value)], ["Source", p.source_id ? src(srcKind(p.source_id), p.source) : null], ["Evidence files", p.evidence_count ? String(p.evidence_count) : null]]),
          p.mismatch ? h("p", { class: "notice warn" }, "Two sources give this figure differently. Settle it once in ", h("a", { href: ctx.href("quality/crosswalk") }, "One figure, every return"), "; every return then reads the chosen source.") : null,
          h("p", { class: "small muted" }, "Extended Profile figures are shared figures: change them where they are kept, never here.")) }] });
    }
    const m = x.m, can = ctx.user.writable_offices.includes(m.office);
    const yc = m.year_check;
    return inspectorPane({ title: `NAAC ${m.code}, ${a.year}`, sub: m.title, back: () => queue.clear(),
      chips: [statusChip(m.status, L), h("span", { class: "chip" }, m.kind === "Q" ? "Quantitative (QnM)" : "Qualitative (QlM)")],
      actions: [h("a", { class: "btn small", href: ctx.href("quality/naac", { open: `NAAC-HS:${m.code}` }) }, "Open in Metrics")],
      tabs: [
        { id: "v", label: "Value for the year", render: () => h("div", { class: "stack-lg" },
          kv([["Criterion", `${x.c.criterion}. ${x.c.name}${m.ki_name ? `, ${m.ki_name}` : ""}`], ["Office", ctx.officeName(m.office)], ["Recorded", m.value ?? null], ["Source", m.source ? h("span", {}, m.source, m.note ? h("span", { class: "sub" }, m.note) : null) : null],
            yc ? ["From the figures", h("span", {}, `${yc.value}${yc.unit === "%" ? "%" : ` ${yc.unit}`}`, h("span", { class: "sub" }, yc.formula))] : null,
            m.cycle1_value ? [`${cycle()} value`, m.cycle1_value] : null]),
          m.loop_credits?.length && !m.value ? h("p", { class: "notice" }, `The ${m.loop_credits.map((c) => `${c.loop} loop sealed ${c.n} ${c.n === 1 ? "record" : "records"}`).join(" and ")} for this metric in ${a.year}. `,
            "Write the response from them; ", h("a", { href: ctx.href("quality/naac", { open: `NAAC-HS:${m.code}` }) }, "each is listed under the metric"), ".") : null,
          can ? form([aqarValueField(m), field("Note", h("input", { name: "note", maxlength: 300 })),
            field("Evidence file", fileInput(), "Optional. Without one the item stays incomplete.")], "Save the value", async (fd) => {
              const file = fd.get("file");
              let evidence_id = null;
              if (file && file.size) evidence_id = (await uploadEvidence(file, `AQAR ${a.year} ${m.code}`, m.office)).id;
              await api(`/api/aqar/${a.year}/metric/${m.code}`, { method: "PUT", body: { value: fd.get("value"), note: fd.get("note") || null, evidence_id } });
              toast(`Saved for ${a.year}. The ledger records the value and who entered it.`); reopen(x.k);
            }) : h("p", { class: "small muted" }, `Values are entered by ${ctx.officeName(m.office)}.`)) },
        { id: "e", label: `Evidence (${(m.evidence?.length || 0) + (m.vault_evidence ? 1 : 0)})`, render: () => h("div", { class: "stack" },
          m.vault_evidence ? h("ul", { class: "file-list" }, fileItem(m.vault_evidence, { vault: true })) : null,
          m.evidence.length ? h("ul", { class: "file-list" }, m.evidence.map((f) => fileItem(f, { corpus: a.corpus, meta: [f.kind, f.year] })),
            m.evidence_count > m.evidence.length ? h("li", { class: "muted small" }, `${m.evidence_count - m.evidence.length} more under Metrics by criterion`) : null)
            : h("p", { class: "muted" }, `No file for ${a.year} in the ${cycle()} folder.`),
          a.corpus.available ? null : h("p", { class: "small muted" }, "Cycle 1 files show as Path only until the evidence folder is set in Administration, Set-up; then they open as the actual documents. Vault uploads open and download now.")) },
      ] });
  }
  const bench = workbench(queue, overview());
  if (ctx.query.open) setTimeout(() => queue.pick(ctx.query.open), 0);
  return bench.el;
}

function textItem(ctx, a, t) {
  const can = ctx.user.writable_offices.includes(t.office);
  return h("div", { class: "stack" },
    h("div", { class: "row" }, h("h3", {}, t.label), statusChip(t.status, a.status_labels)),
    t.text ? h("p", { class: "prose" }, t.text) : h("p", { class: "muted" }, "Not written yet."),
    t.source ? h("p", { class: "small muted" }, `${t.source}, ${fmtDate(t.entered_at)}.`) : null,
    can ? h("div", { class: "actions" }, h("button", { class: "btn small", type: "button", onclick: () => {
      const { close } = drawer(t.label, form([field("Text", h("textarea", { name: "text", rows: 10, maxlength: 6000, required: true }, t.text || ""))], "Save", async (fd) => {
        await api(`/api/aqar/${a.year}/text/${t.key}`, { method: "PUT", body: { text: fd.get("text") } });
        close(); toast("Saved. The ledger records who wrote it."); ctx.reload();
      }), { subtitle: `AQAR ${a.year}` });
    } }, t.text ? "Edit" : "Write"),
    t.key === "a.contact" ? null : h("button", { class: "btn small", type: "button", onclick: async () => {
      try {
        const d = await api(`/api/aqar/${a.year}/text/${t.key}/draft`, { method: "POST", body: { use_ai: true } });
        reviewDraft(ctx, d, { title: `Draft: ${t.label}`, approveLabel: "Approve and save the text",
          intro: h("p", { class: "small muted" }, "Drafted from the year's completed duties, approved directives, sittings and open warnings. Check every line; [to confirm] marks a gap.") });
      } catch (err) { toast(err.message, "bad"); }
    } }, icon("spark", 18), "Draft with the copilot")) : null);
}

// The value field for one AQAR metric, shaped by what NAAC asks for (14.0, from 13.1): a qualitative metric takes a
// narrative with quick confirmations; an option metric takes Option A to E with what each means; a number takes its
// own unit and an example for that metric only.
function aqarValueField(m) {
  const sp = m.input_spec || {};
  const entered = m.source?.startsWith("Entered") ? (m.value || "") : "";
  if (sp.type === "qualitative") {
    const ta = h("textarea", { name: "value", rows: 4, maxlength: 2000, required: true, placeholder: sp.placeholder || "" }, entered);
    const presets = (sp.presets || []).length ? h("div", { class: "presets", role: "group", "aria-label": "Quick confirmations" },
      sp.presets.map((p) => h("button", { type: "button", onclick: () => { ta.value = p; ta.focus(); } }, p))) : null;
    return h("div", { class: "stack", style: { gap: "8px" } }, field(sp.label || "Response for the year", ta, sp.hint), presets);
  }
  if (sp.type === "options" || sp.type === "select") {
    const raw = (entered || m.value || "").trim();
    const norm = /^[A-E]$/i.test(raw) ? `Option ${raw.toUpperCase()}` : raw;
    const opts = [["", "Choose the option"], ...(sp.options || [])];
    return field(sp.label || "Option that applies", select("value", opts, opts.some(([v]) => v === norm) ? norm : "", { required: true }), sp.hint);
  }
  return field(sp.label || "Value for the year", h("input", { name: "value", required: true, maxlength: 200, placeholder: sp.placeholder || "", value: entered }),
    sp.hint || "As recorded for the year.");
}

function aqarMetricDrawer(ctx, a, m) {
  const can = ctx.user.writable_offices.includes(m.office);
  const ev = m.evidence.length ? h("ul", { class: "file-list" }, m.evidence.map((f) => fileItem(f, { corpus: a.corpus, meta: [f.kind, f.year] })),
    m.evidence_count > m.evidence.length ? h("li", { class: "muted small" }, `${m.evidence_count - m.evidence.length} more under NAAC, Metrics by criterion`) : null) : null;
  const yc = m.year_check;
  const entry = can ? form([
    aqarValueField(m),
    field("Note", h("input", { name: "note", maxlength: 300 })),
    field("Evidence file", fileInput(), "Optional. Without one the item stays incomplete."),
  ], "Save the value", async (fd) => {
    const file = fd.get("file");
    let evidence_id = null;
    if (file && file.size) evidence_id = (await uploadEvidence(file, `AQAR ${a.year} ${m.code}`, m.office)).id;
    await api(`/api/aqar/${a.year}/metric/${m.code}`, { method: "PUT", body: { value: fd.get("value"), note: fd.get("note") || null, evidence_id } });
    close(); toast(`Saved for ${a.year}. The ledger records the value and who entered it.`); ctx.reload();
  }) : h("p", { class: "small muted" }, `Values are entered by ${ctx.officeName(m.office)}.`);
  const { close } = drawer(`NAAC ${m.code}, ${a.year}`, h("div", { class: "stack-lg" },
    h("p", {}, m.title),
    h("div", { class: "row" }, statusChip(m.status, a.status_labels), h("span", { class: "chip" }, m.kind === "Q" ? "Quantitative (QnM)" : "Qualitative (QlM)")),
    h("dl", { class: "kv" },
      h("dt", {}, "Value"), h("dd", {}, m.value ?? h("span", { class: "muted" }, "Missing")),
      h("dt", {}, "Source"), h("dd", {}, m.source || h("span", { class: "muted" }, "None"), m.note ? h("span", { class: "sub" }, m.note) : null),
      yc ? [h("dt", {}, "For this year"), h("dd", {}, `${yc.value}${yc.unit === "%" ? "%" : ` ${yc.unit}`}`, h("span", { class: "sub" }, yc.formula))] : null,
      h("dt", {}, "Office"), h("dd", {}, ctx.officeName(m.office)),
      m.vault_evidence ? [h("dt", {}, "Uploaded evidence"), h("dd", {}, h("ul", { class: "file-list" }, fileItem(m.vault_evidence, { vault: true })))] : null),
    ev ? h("div", { class: "stack" }, h("h3", {}, `Evidence for the year in the ${cycle()} folder`), ev) : null,
    h("div", { class: "stack" }, h("h3", {}, "Enter or correct the value"), entry)),
  { subtitle: `AQAR ${a.year}` });
}

// ------------------------------------------------ crosswalk
const FW = ["NAAC", "NIRF", "NBA", "AISHE"];
const canDispatch = (ctx) => ctx.user.role !== "auditor" && (ctx.user.role === "caio" || (ctx.user.post && ctx.user.post.tier < 6));

export async function crosswalkTab(ctx) {
  const x = await api("/api/crosswalk");
  const open = (f) => figureDrawer(ctx, x, f);
  const want = ctx.query.open;
  if (want) { const f = x.figures.find((r) => r.code === want); if (f) setTimeout(() => open(f), 0); }
  return h("div", { class: "stack-lg" },
    figures([
      { value: String(x.summary.figures), label: "Figures shared by returns", meta: [`${x.summary.uses} uses in four returns`] },
      { value: String(x.summary.mismatched_figures), label: "Figures whose sources disagree", meta: ["Beyond rounding"] },
      { value: `${x.checks.filter((c) => c.agree).length} of ${x.checks.length}`, label: "NAAC metrics that recompute", meta: [`Against ${cycle()}`] },
      { value: String(x.summary.checks_disagreeing), label: "Metrics no longer supported", meta: ["After a figure changed"] },
    ]),
    h("section", { class: "panel flush" },
      h("div", { class: "panel-head" }, h("div", {}, h("h2", {}, "One figure, every return"),
        h("p", {}, "Each figure is kept once. The returns read it from here, so a correction reaches all of them and the ledger records it. Select a figure to see every source and correct it.")),
        ctx.user.writable_offices.length ? h("button", { class: "btn", type: "button", onclick: async () => extractDrawer(ctx, await api("/api/ai/status")) }, icon("spark", 18), "Read figures from a file") : null),
      dataTable({ caption: "Crosswalk of figures to framework returns", rows: x.figures, onOpen: open, columns: [
        { key: "name", label: "Figure", title: true, sort: (f) => f.name, render: (f) => titleCell(f.name, f.unit) },
        { key: "latest", label: "Latest", num: true, render: (f) => f.latest ? [fmt(f.latest.value, f.unit), h("span", { class: "sub" }, f.latest_year, " ", src(srcKind(f.latest.source_id), f.latest.source_title))] : "" },
        // 12.15: one column of pills, one per field the figure fills, each naming its return: the "one figure,
        // every return" reading at a glance, and narrow enough that the table never scrolls sideways.
        { key: "fills", label: "Fills", wrap: true, render: (f) => f.uses.length ? h("span", { class: "xw-pills wide" }, f.uses.map((x) => h("span", { class: `xw-pill fw-${x.framework.toLowerCase()}`,
          title: `${x.framework} ${x.field}: ${x.ref}${x.note ? `. ${x.note}` : ""}` }, h("b", {}, x.framework), " ", x.field.length > 26 ? `${x.field.slice(0, 25)}…` : x.field)))
          : h("span", { class: "muted" }, "Not used yet") },
        { key: "state", label: "Sources", sort: (f) => -f.mismatch_years.length, render: (f) => f.mismatch_years.length
          ? h("span", { class: "chip warn" }, `Differ in ${f.mismatch_years.join(", ")}`) : !f.latest ? h("span", { class: "chip warn" }, "No value") : h("span", { class: "chip ok" }, "Agree") },
        { key: "gap", label: "", render: (f) => (f.mismatch_years.length || !f.latest) && canDispatch(ctx) ? h("button", { class: "btn small", type: "button",
          onclick: (e) => { e.stopPropagation(); openDispatch({ title: f.latest ? `Reconcile ${f.name}: the sources differ in ${f.mismatch_years.join(", ")}` : `Record ${f.name} with its source`, priority: "high" }); } }, "Assign") : "" },
      ] })),
    h("section", { class: "panel flush" },
      h("div", { class: "panel-head" }, h("div", {}, h("h2", {}, "NAAC metrics recomputed from the figures"),
        h("p", {}, `If a figure behind a metric changes, the metric's reported ${cycle()} value is checked again.`))),
      dataTable({ caption: "Recomputed NAAC metrics", rows: x.checks, columns: [
        { key: "metric", label: "Metric", render: (c) => h("a", { href: ctx.href("quality/naac", { open: `NAAC-HS:${c.metric}` }) }, h("strong", {}, c.metric)) },
        { key: "label", label: "What is recomputed", title: true, render: (c) => titleCell(c.label, c.formula) },
        { key: "value", label: "From figures", num: true, render: (c) => c.value === null ? "" : `${num(c.value)}${c.unit === "%" ? "%" : ""}` },
        { key: "reported", label: `${cycle()}`, num: true, render: (c) => c.reported || "" },
        { key: "agree", label: "Result", render: (c) => c.agree ? h("span", { class: "chip ok" }, "Agrees") : c.agree === false ? h("span", { class: "chip bad" }, `Differs by ${num(c.difference)}`) : h("span", { class: "chip" }, "Not enough data") },
      ] })));
}

function figureDrawer(ctx, x, f) {
  const years = Object.keys(f.years).sort();
  const can = ctx.user.writable_offices.includes(f.office) && !f.formula;
  const table = h("div", { class: "table-wrap" }, h("table", {},
    h("thead", {}, h("tr", {}, h("th", {}, "Year"), h("th", {}, "In use"), h("th", {}, "Other sources"))),
    h("tbody", {}, years.map((y) => {
      const v = f.years[y];
      return h("tr", {}, h("td", {}, y),
        h("td", { class: "wrap" }, h("strong", { style: { fontWeight: 600 } }, fmt(v.value, f.unit)), " ", src(srcKind(v.source_id), v.source_title), h("span", { class: "sub" }, v.section)),
        h("td", { class: "wrap" }, v.others.length ? v.others.map((o) => h("div", {}, `${fmt(o.value, f.unit)} `, src(srcKind(o.source_id), x.sources[o.source_id]?.title || o.section),
          h("span", { class: "sub" }, o.section))) : h("span", { class: "muted" }, "None"),
          v.mismatch ? h("span", { class: "chip warn" }, `Differs by ${num(v.difference)}`) : null));
    }))));
  const uses = h("ul", { class: "uses" }, f.uses.map((u) => h("li", {}, h("strong", {}, `${u.framework} `), u.field, h("span", { class: "sub" }, u.ref + (u.note ? `. ${u.note}` : "")))));
  const hasEntered = years.filter((y) => f.years[y].source_id === "ENTERED");
  const correct = can ? form([
    h("div", { class: "field-row" },
      field("Year", select("year", [...years, ...["2024-25"].filter((y) => !years.includes(y))].map((y) => [y, y]), years[years.length - 1])),
      field(`Value (${f.unit})`, h("input", { name: "value", type: "number", step: "any", min: 0, required: true }))),
    field("Reason", h("input", { name: "reason", required: true, minlength: 3, maxlength: 300 }), "Recorded in the ledger with the value it replaces."),
  ], "Correct this figure", async (fd) => {
    const r = await api(`/api/figures/${f.code}/${fd.get("year")}`, { method: "POST", body: { value: Number(fd.get("value")), reason: fd.get("reason") } });
    close(); toast(r.affects.returns.length ? `Corrected once. Updates ${r.affects.returns.join(", ")}${r.affects.naac_metrics.length ? `, and rechecks NAAC ${r.affects.naac_metrics.join(", ")}` : ""}. Ledger entry #${r.ledger_seq}.`
      : `Corrected. Ledger entry #${r.ledger_seq}.`); ctx.reload();
  }, { extra: hasEntered.length ? h("button", { class: "btn", type: "button", onclick: async () => {
    const y = hasEntered[hasEntered.length - 1];
    await api(`/api/figures/${f.code}/${y}`, { method: "POST", body: { value: null, reason: "Correction withdrawn" } });
    close(); toast(`Correction for ${y} withdrawn; the published figure applies again.`); ctx.reload();
  } }, "Withdraw my correction") : null }) : h("p", { class: "small muted" }, f.formula ? "Computed from other figures; correct those instead." : `Corrected by an officer who writes for ${ctx.officeName(f.office)}.`);
  const { close } = drawer(f.name, h("div", { class: "stack-lg" },
    h("p", { class: "muted" }, `${f.unit}. Kept by ${ctx.officeName(f.office)}.${f.tolerance ? ` Values within ${f.tolerance} of each other count as the same (rounding in published returns).` : ""}`),
    table,
    h("div", { class: "stack" }, h("h3", {}, "Used by"), uses),
    h("div", { class: "stack" }, h("h3", {}, "Correct a value"), correct)),
  { subtitle: "Figure" });
}

// ------------------------------------------------ NIRF data return (inside the NIRF tab)
export async function nirfReturnSection(ctx) {
  const cycle = ctx.query.cycle || "2025";
  const r = await api(`/api/nirf/return/${cycle}`);
  const sel = select("cycle", [["2025", "NIRF 2025 (data 2021-22 to 2023-24)"], ["2026", "NIRF 2026 (data 2022-23 to 2024-25)"]], cycle,
    { "aria-label": "NIRF cycle", onchange: () => { location.hash = ctx.href("quality/nirf", { cycle: sel.value }); } });
  return h("section", { class: "panel flush" },
    h("div", { class: "panel-head" },
      h("div", {}, h("h2", {}, "Data return: draft"), h("p", {}, `${r.filled} of ${r.cells} cells come from recorded figures; the rest are marked missing. `, src("framework", r.reference, r.url))),
      h("div", { class: "actions" }, sel, h("a", { class: "btn small", href: `/api/nirf/return/${cycle}/export.csv`, download: `NIRF-${cycle}-data-return-draft.csv` }, icon("download", 18), "CSV"))),
    r.sections.map((s) => h("div", { class: "stack", style: { padding: "0 0 8px" } },
      h("h3", { style: { padding: "16px 24px 0" } }, s.title),
      h("div", { class: "table-wrap" }, h("table", {},
        h("thead", {}, h("tr", {}, h("th", {}, "Field"), r.years.map((y) => h("th", { class: "num" }, y)))),
        h("tbody", {}, s.fields.map((f) => h("tr", {},
          h("td", { class: "wrap" }, f.label, f.note ? h("span", { class: "sub" }, f.note) : null),
          f.cells.map((c) => h("td", { class: "num" }, c.value === null ? h("span", { class: "chip bad" }, "Missing")
            : [fmt(c.value, f.unit), h("span", { class: "sub" }, src(srcKind(c.source_id), c.source), c.mismatch ? [" ", h("span", { class: "chip warn", title: "Sources disagree; see the crosswalk" }, "Sources differ")] : null)]))))))))));
}

// ------------------------------------------------ projections
export async function projectionTab(ctx) {
  const host = h("div", { class: "stack-lg" });
  const state = { naac: { metric_gp: {} }, nirf: { marks: {}, inputs: {}, figures: {} } };
  const canSave = ctx.user.writable_offices.includes("QUALITY");
  async function run(whatIf) {
    const p = whatIf ? await api("/api/projection/what-if", { method: "POST", body: clean(state) }) : await api("/api/projection");
    host.replaceChildren(render(p, whatIf));
  }
  function clean(s) {
    const strip = (o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== "" && v !== null && v !== undefined && !(typeof v === "object" && !Object.keys(v).length)));
    return { naac: strip({ ...s.naac, metric_gp: strip(s.naac.metric_gp) }), nirf: strip({ ...s.nirf, marks: strip(s.nirf.marks), inputs: strip(s.nirf.inputs) }) };
  }
  const numIn = (value, onchange, attrs = {}) => h("input", { type: "number", step: "any", class: "num-in", value: value ?? "", oninput: (e) => onchange(e.target.value === "" ? "" : Number(e.target.value)), ...attrs });
  function render(p, whatIf) {
    const n = p.naac, r = p.nirf;
    const actions = h("div", { class: "toolbar" },
      h("button", { class: "btn primary", type: "button", onclick: () => run(true).catch((e) => toast(e.message, "bad")) }, "Recalculate with these assumptions"),
      h("button", { class: "btn", type: "button", onclick: () => { state.naac = { metric_gp: {} }; state.nirf = { marks: {}, inputs: {}, figures: {} }; run(false); } }, "Back to the saved assumptions"),
      canSave ? h("button", { class: "btn", type: "button", onclick: async () => {
        await api("/api/projection/settings", { method: "PUT", body: clean(state) }); toast("Saved as the default assumptions. The ledger records the change."); run(false);
      } }, "Save as default") : null,
      whatIf ? h("span", { class: "chip warn" }, "What-if: not stored") : null);

    const BAND_LIST = n.method?.bands || [];
    const nextBandTarget = [...BAND_LIST].reverse().find(([cut]) => n.cgpa !== null && cut > n.cgpa);
    const naacHead = h("section", { class: "panel stack-lg" },
      h("div", { class: "row between" }, h("h2", {}, `NAAC: projected outcome under the ${cycle()} method`),
        h("div", { class: "big-figure" }, n.cgpa ?? "–", h("span", { class: "unit" }, n.band ? ` CGPA, band ${n.band}` : " CGPA"))),
      nextBandTarget ? h("p", { class: "notice" },
        `Current estimate is ${(nextBandTarget[0] - n.cgpa).toFixed(2)} CGPA points away from Band ${nextBandTarget[1]} (${nextBandTarget[0]}+). Focus on the lowest-scoring criteria below to close the gap fastest.`)
        : null,
      h("p", { class: "notice warn" }, n.method.note),
      h("ol", { class: "steps" }, n.method.steps.map((s) => h("li", {}, s))),
      h("p", { class: "small muted" }, `Scored: ${n.coverage.scored} of ${n.coverage.metrics} metrics (${n.coverage.from_evidence} from recorded values, ${n.coverage.assumed} on assumptions). Not scored: ${n.coverage.not_scored}. `,
        src("framework", n.method.reference, n.method.url)),
      h("div", { class: "field-row" },
        field("Qualitative grade point (0 to 4)", numIn(n.inputs.qualitative_gp, (v) => { state.naac.qualitative_gp = v; }, { min: 0, max: 4, step: 0.05, placeholder: "0.00 to 4.00" }), "Assumed peer-team score for every qualitative metric."),
        field("Benchmark for percentages", numIn(n.inputs.percent_benchmark, (v) => { state.naac.percent_benchmark = v; }, { min: 1, max: 100, step: 1, placeholder: "1 to 100 %" }), "A percentage earns 4 at or above it. NAAC does not publish one.")),
      dataTable({ caption: "Criteria", rows: n.criteria, columns: [
        { key: "n", label: "Criterion", render: (c) => h("strong", {}, String(c.n)) },
        { key: "name", label: "Name", title: true, render: (c) => titleCell(c.name, `${c.scored} of ${c.metrics} metrics scored, ${c.assumed} on assumptions`) },
        { key: "weight", label: "Weight", num: true, render: (c) => numIn(c.weight, (v) => { (state.naac.criterion_weights ||= {})[c.n] = v; }, { min: 0, step: 5, placeholder: "Weight", "aria-label": `Weight of criterion ${c.n}` }) },
        { key: "gp", label: "Grade point", num: true, render: (c) => c.gp === null ? h("span", { class: "muted" }, "Not scored") : String(c.gp) },
        { key: "bar", label: "", render: (c) => h("div", { style: { width: "100px" } }, meter((100 * (c.gp || 0)) / 4)) },
      ] }),
      h("p", { class: "small muted" }, n.method.criterion_weights_note, " Bands: ", n.method.bands.map(([f, b]) => `${b} from ${f}`).join(", "), "."));

    const metricTable = h("details", { class: "panel flush fold" },
      h("summary", {}, h("strong", {}, "Every metric's grade point and where it came from"), h("span", { class: "muted small" }, " Set a grade point to try a what-if.")),
      dataTable({ caption: "Metric grade points", rows: n.metrics, pageSize: 15, columns: [
        { key: "code", label: "Metric", sort: (m) => m.code.split(".").map((x) => x.padStart(3, "0")).join("."), render: (m) => h("strong", {}, m.code) },
        { key: "title", label: "Metric and how it was scored", title: true, render: (m) => titleCell(m.title, m.how) },
        { key: "value", label: "Value", num: true, render: (m) => [m.value || h("span", { class: "muted" }, "None"), h("span", { class: "sub" }, m.value_from)] },
        { key: "gp", label: "Grade point", num: true, sort: (m) => m.gp ?? -1, render: (m) => m.gp === null ? h("span", { class: "muted" }, "–") : String(m.gp) },
        { key: "set", label: "What-if", render: (m) => numIn(state.naac.metric_gp[m.code], (v) => { state.naac.metric_gp[m.code] = v; }, { min: 0, max: 4, step: 0.05, placeholder: "0 to 4", "aria-label": `Grade point for ${m.code}` }) },
      ] }));

    const integ = r.integrity || {};
    const nirf = h("section", { class: "panel stack-lg" },
      h("div", { class: "row between" }, h("h2", {}, `NIRF: estimated score (${r.year} figures)`),
        h("div", { class: "big-figure" }, num(r.score), h("span", { class: "unit" }, ` of 100 so far; ${num(r.awaiting_weighted)} awaiting estimates`))),
      h("p", { class: "notice" }, r.method.note, ` ${num(r.awaiting_weighted)} weighted marks are still waiting for an estimate and count as 0.`,
        integ.rp_penalty ? ` Integrity deduction active: −${num(integ.rp_penalty)} RP marks.` : " Exact Decimal arithmetic · 0 integrity deductions."),
      h("ol", { class: "steps" }, r.method.steps.map((s) => h("li", {}, s))),
      h("div", { class: "field-row" },
        field("Retracted papers (NIRF RP −1.50 each)", numIn(state.nirf.retracted_papers ?? integ.retracted_papers ?? 0, (v) => { state.nirf.retracted_papers = v; }, { min: 0, step: 1, placeholder: "0" }), "Negative adjustment under NIRF integrity norm."),
        field("Excessive self-citations (−0.25 each)", numIn(state.nirf.excessive_self_citations ?? integ.excessive_self_citations ?? 0, (v) => { state.nirf.excessive_self_citations = v; }, { min: 0, step: 1, placeholder: "0" }), "Deducted from RP before weighting.")),
      h("div", { class: "field-row wrap3" }, Object.values(r.inputs).map((i) => field(i.label,
        numIn(state.nirf.inputs[i.key] ?? i.value, (v) => { state.nirf.inputs[i.key] = v; }, { min: 0, max: 100, step: 0.01, placeholder: "0 to 100" }), `${i.from}${i.note ? `. ${i.note}` : ""}`))),
      dataTable({ caption: "NIRF sub-parameters", rows: r.parts, pageSize: 15, columns: [
        { key: "code", label: "Part", render: (x) => [h("strong", {}, x.code), h("span", { class: "sub" }, x.param)] },
        { key: "how", label: "How it is scored now", title: true, render: (x) => titleCell(x.how_now, [Object.entries(x.used || {}).map(([k, v]) => `${k}: ${num(v.value)} (${v.source}${v.year ? `, ${v.year}` : ""})`).join("; ") || x.why, (x.framework_tags || []).join(" · ")].filter(Boolean).join(" | ")) },
        { key: "max", label: "Out of", num: true },
        { key: "score", label: "Score", num: true, render: (x) => x.score === null ? h("span", { class: "chip warn" }, "Awaiting") : num(x.score) },
        { key: "est", label: "Estimate", render: (x) => x.how === "estimate" || x.code in state.nirf.marks ? numIn(state.nirf.marks[x.code], (v) => { state.nirf.marks[x.code] = v; }, { min: 0, max: x.max, step: 0.01, placeholder: `0 to ${x.max}`, "aria-label": `Marks for ${x.code}` }) : "" },
      ] }),
      dataTable({ caption: "NIRF parameters", rows: Object.entries(r.parameters).map(([k, v]) => ({ k, ...v })), columns: [
        { key: "k", label: "Parameter", render: (x) => h("strong", {}, x.k) },
        { key: "weight", label: "Weight", num: true, render: (x) => `${Math.round(x.weight * 100)}%` },
        { key: "score", label: "Score", num: true, render: (x) => `${num(x.score)} of ${x.max}` },
        { key: "awaiting", label: "Awaiting", num: true, render: (x) => x.awaiting ? `${x.awaiting} marks` : "0" },
      ] }));

    const figWhatIf = h("details", { class: "panel fold" },
      h("summary", {}, h("strong", {}, "Try a different figure"), h("span", { class: "muted small" }, " For example more full-time teachers. Nothing is stored.")),
      (() => {
        const fsel = select("fig", [["full_time_teachers", "Full-time teachers"], ["students", "Students"], ["infra_expenditure", "Infrastructure expenditure"], ["expenditure_ex_salary", "Expenditure excluding salary"]], "full_time_teachers", { "aria-label": "Figure" });
        const simYears = ctx.terms?.years?.length ? ctx.terms.years : ["2021-22", "2022-23", "2023-24", "2024-25", "2025-26", "2026-27"];
        const defSimYr = simYears.includes(r.year) ? r.year : simYears[simYears.length - 1];
        const ysel = select("yr", simYears.map((y) => [y, y]), defSimYr, { "aria-label": "Year" });
        const val = h("input", { type: "number", step: "any", min: 0, class: "num-in", "aria-label": "Value" });
        return h("div", { class: "toolbar" }, fsel, ysel, val, h("button", { class: "btn", type: "button", onclick: () => {
          if (val.value === "") return toast("Enter a value first.", "bad");
          const figs = { ...(state.naac.figures || {}) };
          figs[fsel.value] = { ...(figs[fsel.value] || {}), [ysel.value]: Number(val.value) };
          state.naac.figures = figs; state.nirf.figures = figs;
          run(true).catch((e) => toast(e.message, "bad"));
        } }, "Apply"));
      })());
    return h("div", { class: "stack-lg" }, actions, movesHost, naacHead, nirf, figWhatIf, metricTable,
      h("p", { class: "small muted" }, "Both are planning estimates: they show their method and every input, and neither promises a grade or a rank."));
  }
  const movesHost = h("div", {});
  api("/api/projection/top-actions").then((t) => movesHost.replaceChildren(movesPanel(t))).catch(() => {});
  const base = await api("/api/projection");
  await run(false);
  return h("div", { class: "stack-lg" }, scenarioPanel(base), host);
}

// Scenario sliders (12.14): move a decision and see the computed parts move. Recruiting teachers changes F in FSR;
// those with a Ph.D. also change the share used in FQ; the qualitative grade point is the peer-team assumption behind
// NAAC's qualitative metrics. Only formulas the console holds move; nothing is stored or ledgered.
function scenarioPanel(base) {
  const fsr = base.nirf.parts.find((p) => p.code === "FSR");
  const fq = base.nirf.parts.find((p) => p.code === "FQ");
  const F = fsr?.used?.["F (full-time teachers)"]?.value, N = fsr?.used?.["N (students)"]?.value, year = base.nirf.year;
  const pct = base.nirf.inputs.phd_faculty_pct?.value;
  if (!F || !N) return null;
  const slider = (label, min, max, step, value, fmtV) => {
    const input = h("input", { type: "range", min, max, step, value, "aria-label": label });
    const out = h("output", { class: "scn-out" }, fmtV(value));
    input.addEventListener("input", () => { out.textContent = fmtV(Number(input.value)); schedule(); });
    return { input, el: h("label", { class: "scn-control" }, h("span", { class: "scn-label" }, label), h("span", { class: "row", style: { flexWrap: "nowrap" } }, input, out)) };
  };
  const hire = slider("Full-time teachers recruited", 0, 120, 1, 0, (v) => `+${v}`);
  const phd = slider("Of whom hold a Ph.D.", 0, 120, 1, 0, (v) => `${v}`);
  const qgp = slider("Peer-team grade point for qualitative metrics (NAAC)", 2, 4, 0.05, base.naac.inputs.qualitative_gp, (v) => Number(v).toFixed(2));
  const out = h("div", { class: "scn-results", "aria-live": "polite" });
  const cell = (label, before, after, fmtV, unit = "", lowerIsBetter = false) => {
    const d = after === null || before === null ? null : after - before;
    const good = d !== null && (lowerIsBetter ? d < -0.004 : d > 0.004), bad = d !== null && (lowerIsBetter ? d > 0.004 : d < -0.004);
    return h("div", { class: "scn-cell" }, h("span", { class: "k" }, label),
      h("span", { class: "v" }, after === null ? "Not computed" : `${fmtV(after)}${unit}`),
      h("span", { class: `delta ${good ? "up" : bad ? "down" : ""}` }, d === null ? "" : Math.abs(d) < 0.005 ? "No change" : `${d > 0 ? "+" : "−"}${fmtV(Math.abs(d))}${unit} from ${fmtV(before)}${unit}`));
  };
  const two = (v) => Number(v).toFixed(2);
  let timer, seq = 0;
  function schedule() { clearTimeout(timer); timer = setTimeout(go, 220); }
  async function go() {
    const n = Number(hire.input.value), m = Math.min(Number(phd.input.value), n);
    if (Number(phd.input.value) > n) phd.input.value = String(n);
    const figures = { full_time_teachers: { [year]: F + n } };
    const inputs = pct !== null && pct !== undefined ? { phd_faculty_pct: ((pct / 100) * F + m) / (F + n) * 100 } : {};
    const mine = ++seq;
    try {
      const r = await api("/api/projection/what-if", { method: "POST", body: { naac: { figures, qualitative_gp: Number(qgp.input.value) }, nirf: { figures, inputs } } });
      if (mine !== seq) return;
      const after = (code) => r.nirf.parts.find((p) => p.code === code)?.score ?? null;
      out.replaceChildren(
        cell("Students per teacher", N / F, N / (F + n), two, " : 1", true),
        cell("NIRF FSR marks (of 25)", fsr.score, after("FSR"), two),
        cell("NIRF FQ marks (of 10)", fq?.score ?? null, after("FQ"), two),
        cell("NIRF score, computed parts", base.nirf.score, r.nirf.score, two),
        cell(`NAAC planning CGPA (${r.naac.band})`, base.naac.cgpa, r.naac.cgpa, two));
    } catch (e) { out.replaceChildren(h("p", { class: "error-text" }, e.message)); }
  }
  go();
  return h("section", { class: "panel scenario" },
    h("div", { class: "panel-head" }, h("div", {}, h("h2", {}, t("Scenario: what a decision would change")),
      h("p", {}, `Move a slider; the computed parts are worked out again from ${F} full-time teachers and ${N} students (${year}). A projection, not a promise of a rank or grade; nothing is stored.`))),
    h("div", { class: "scn-grid" }, h("div", { class: "stack" }, hire.el, phd.el, qgp.el), out));
}

function movesPanel(t) {
  const rows = [
    ...t.nirf.filter((x) => x.gain).map((x) => ({ what: x.action, effect: `NIRF +${num(x.gain)} weighted marks`, now: `${x.part} ${num(x.now)} of ${x.max}` })),
    ...t.naac.map((x) => ({ what: `${x.action}: ${x.title}`, effect: `CGPA +${x.gain.toFixed(3)}`, now: `${x.now}, grade point ${x.gp}` })),
  ].slice(0, 4);
  return h("section", { class: "panel flush" },
    h("div", { class: "panel-head" }, h("div", {}, h("h2", {}, "What would move the scores most"), h("p", {}, t.note))),
    rows.length ? dataTable({ caption: "Actions that move the scores most", rows, columns: [
      { key: "what", label: "Action", title: true, render: (r) => titleCell(r.what, `Now: ${r.now}`) },
      { key: "effect", label: "Effect", num: true },
    ] }) : empty("Nothing measurable to move under the current assumptions."));
}

// ------------------------------------------------ NABH (dental teaching hospital)
export function nabhIntro(r) {
  const n = r.nabh;
  return h("section", { class: "panel stack" },
    h("h2", {}, `NABH for the ${hospital()}`),
    h("p", {}, n.summary),
    h("p", { class: "small muted" }, src("framework", n.reference, n.url), " Each chapter is a work item: assign it, submit its evidence, and a second officer approves it."));
}
