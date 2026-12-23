// The contradiction shield and the data bridge (12.15).
// Shield: every place where the record disagrees with itself, each saying what resolving it settles. A figure whose
// sources differ opens side by side; the officer names the source that stands, gives the reason, and that one choice
// is sealed in the ledger and read by every return. Metric-level differences open the metric, where the IQAC decides.
// Bridge: for each shared figure, where it comes from now, when it last changed and how many return fields read it,
// so an officer can see that a number is entered once and flows everywhere.
import { api, drawer, empty, fmtTime, h, hashText, icon, num, toast } from "../ui.js";
import { t } from "../i18n.js";

const KIND = { figure: "Two sources disagree", metric: "SSR against DVV", records: "Records against SSR" };

export function shieldPanel(ctx, c, { limit = 5, compact = false } = {}) {
  const items = c.items;
  const head = h("div", { class: "panel-head" },
    h("div", {}, h("h2", {}, t("Contradictions to settle before a validator finds them")),
      h("p", {}, items.length ? `${items.length} found in the records now: ${c.counts.figure} between sources, ${c.counts.metric} SSR against DVV, ${c.counts.records} records against the SSR.`
        : "None: every shared figure has one value per year, and the SSR, the DVV and the records agree.")),
    items.length > limit ? h("a", { class: "btn small", href: ctx.href("quality/overview") }, `See all ${items.length}`) : null);
  if (!items.length) {
    return h("section", { class: "panel shield clear" }, head,
      c.resolved?.length ? h("p", { class: "small muted" }, `${c.resolved.length} settled so far; the latest: ${c.resolved[0].name}, ${c.resolved[0].period}, by ${c.resolved[0].decided_by}.`) : null);
  }
  return h("section", { class: `panel flush shield${compact ? " compact" : ""}` }, head,
    h("ul", { class: "worklist cards" }, items.slice(0, limit).map((x) => h("li", { class: `sev-${x.severity}` },
      h("div", { class: "what" },
        h("div", { class: "meta" }, h("span", { class: `chip ${x.severity === "high" ? "bad" : "warn"}` }, KIND[x.kind]), h("span", { class: "kind" }, x.year)),
        h("strong", { class: "clamp" }, x.title),
        h("span", { class: "sub clamp", title: x.impact }, x.impact)),
      h("div", { class: "end" }, x.reconcile
        ? h("button", { class: "btn small primary", type: "button", onclick: () => openReconcile(ctx, x) }, "Settle it")
        : h("a", { class: "btn small", href: x.route }, "Open the metric"))))));
}

export function openReconcile(ctx, x) {
  let chosen = x.values.find((v) => v.in_use)?.source_id;
  const note = h("textarea", { id: "reconcile-note", name: "note", rows: 2, maxlength: 500, placeholder: "Why this source stands, for example: the DVV-accepted figure supersedes the SSR." });
  const options = h("div", { class: "recon-grid", role: "radiogroup", "aria-label": "Source that stands" }, x.values.map((v, i) => {
    const input = h("input", { type: "radio", name: "source", value: v.source_id, id: `src-${i}`, checked: v.source_id === chosen,
      onchange: () => { chosen = v.source_id; } });
    return h("label", { class: "recon-card", for: `src-${i}` }, input,
      h("span", { class: "recon-value" }, x.unit === "INR lakh" ? `₹${num(v.value)} lakh` : num(v.value)),
      h("strong", {}, v.title || v.source_id),
      h("span", { class: "sub" }, [v.section, v.in_use ? "In use now" : null].filter(Boolean).join(". ")));
  }));
  const err = h("p", { class: "error-text", role: "alert" });
  const send = h("button", { class: "btn primary", type: "button", onclick: async () => {
    err.textContent = "";
    send.disabled = true;
    try {
      const r = await api(`/api/figures/${encodeURIComponent(x.code)}/${encodeURIComponent(x.year)}/reconcile`, { method: "POST", body: { source_id: chosen, note: note.value } });
      close();
      toast(`Settled and sealed (ledger entry #${r.ledger_seq}). ${r.settles.length ? `Now read by ${r.settles.join(", ")}.` : ""}`);
      ctx.reload();
    } catch (e) { err.textContent = e.message; send.disabled = false; }
  } }, icon("seal", 16), "Seal this source for every return");
  const { close } = drawer(`Settle: ${x.name}, ${x.year}`, h("div", { class: "stack-lg" },
    h("p", {}, x.impact + "."),
    options,
    h("div", { class: "field" }, h("label", { for: "reconcile-note" }, "Reason, sealed with the choice"), note),
    err,
    h("div", { class: "drawer-foot sticky" }, h("span", { class: "small muted" }, "The other values stay on record as reported."), send)),
    { subtitle: "Choose the value that stands. Every return reads it from now on; the ledger keeps the choice and the reason." , wide: true });
}

export function bridgePanel(ctx, d, { limit = 6, compact = false } = {}) {
  const c = d.counts;
  const parts = [[c.official || 0, "from published returns"], [c.entered || 0, "entered by officers"], [c.computed || 0, "computed"], [c.missing || 0, "missing"]].filter(([n]) => n);
  const fresh = d.registers.filter((r) => r.entries);
  return h("section", { class: "panel bridge" },
    h("div", { class: "panel-head" },
      h("div", {}, h("h2", {}, t("One figure, every return")),
        h("p", {}, `${d.figures.length} shared figures feed ${d.uses_total} fields across NAAC, NIRF, AISHE and NBA: ${parts.map(([n, l]) => `${n} ${l}`).join(", ")}. Correct a figure once and every field follows.`)),
      h("a", { class: "btn small", href: ctx.href("quality/crosswalk") }, "Open the crosswalk")),
    compact ? h("div", { class: "stack", style: { gap: "8px" } },
      h("ul", { class: "bridge-list" }, d.figures.slice(0, limit).map((f) => h("li", {},
        h("span", { class: `src-dot ${f.kind}`, "aria-hidden": "true" }),
        h("span", { class: "grow" }, h("strong", {}, f.name), h("span", { class: "sub clamp" }, `${f.kind_label}${f.year ? `, ${f.year}` : ""}. Feeds ${f.feeds}: ${f.feeds_text}`)),
        h("span", { class: "chip seal nowrap" }, `${f.feeds} ${f.feeds === 1 ? "field" : "fields"}`)))),
      fresh.length ? h("p", { class: "small muted" }, `Kept current by ${fresh.length} registers: ${fresh.map((r) => r.feeds.split(":")[0].toLowerCase()).join(", ")}.`) : null) :
    h("div", { class: "bridge-grid" },
      h("ul", { class: "bridge-list" }, d.figures.slice(0, limit).map((f) => h("li", {},
        h("span", { class: `src-dot ${f.kind}`, "aria-hidden": "true" }),
        h("span", { class: "grow" }, h("strong", {}, f.name), h("span", { class: "sub" }, `${f.kind_label}${f.year ? `, ${f.year}` : ""}. Feeds ${f.feeds}: ${f.feeds_text}`)),
        h("span", { class: "small muted nowrap" }, f.changed_at ? `Changed ${fmtTime(f.changed_at).split(",")[0]}` : "")))),
      h("div", { class: "stack", style: { gap: "8px" } },
        h("h3", {}, "Registers that keep it current"),
        fresh.length ? h("ul", { class: "plain" }, fresh.map((r) => h("li", { class: "small" }, h("strong", { style: { fontWeight: 550 } }, r.feeds),
          h("span", { class: "sub" }, `${r.entries} entries, last ${fmtTime(r.last).split(",")[0]}`)))) : empty("No register entries yet.", "Registers fill as offices record admissions, grants, publications and examinations."),
        d.imports.length ? h("p", { class: "small muted" }, `Institution pack loaded ${fmtTime(d.imports[0].loaded_at)}: `, hashText(d.imports[0].sha256, d.imports[0].sha256.slice(0, 12) + "…", "span")) : null)));
}
